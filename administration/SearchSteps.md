# Search Enhancement — Implementation Steps

Each step is scoped so that a single team of Claude Code agents can complete it in one session. Steps are ordered by dependency: each step builds on the output of previous steps.

---

## Step 1: Schema Registry — Searchable Property Descriptors

**Goal:** Extend the schema registry to expose searchable property metadata including property type and title, and add the new `getSearchablePropertyDescriptors` function.

**Files to modify:**
- `server/lib/constants.js` — Add `SCHEMA_PROPERTY_TYPE = "type"` and `SCHEMA_PROPERTY_DESCRIPTION = "description"`.
- `server/lib/schema-registry.js` — Extend the entries in `searchablePropertiesByTypeName` to include `propertyType` (the JSON Schema `type` value) and `title` (the property's `description` from the schema, falling back to the property name). Add and export `getSearchablePropertyDescriptors(typeName)` which returns an array of `{ name, title, type }` objects.

**Tests to add/modify:**
- `test/lib/schema-registry.test.js` — Add tests verifying that `getSearchablePropertyDescriptors("organization")` returns the expected array with correct `name`, `title`, and `type` for `identifier` (string), `name` (string), and `active` (boolean).

**Acceptance criteria:**
- `getSearchablePropertyDescriptors("organization")` returns three entries with the correct property names, types, and titles.
- Existing `getSearchableProperties` behavior is unchanged.
- All existing schema-registry tests still pass.

---

## Step 2: BFF Endpoint — Searchable Properties and Attribute-Specific Search

**Goal:** Add the `GET /api/types/:typeName/searchable-properties` endpoint and modify the search endpoint to accept an `attribute` query parameter for single-attribute, type-aware searching with substring post-filtering.

**Files to modify:**
- `server/lib/constants.js` — Add `QUERY_PARAMETER_ATTRIBUTE`, `ODATA_FILTER_EQUALS_BOOLEAN_TEMPLATE`, `PROPERTY_TYPE_BOOLEAN`.
- `server/routes/types-routes.js` — Add `handleGetSearchableProperties` handler; import `getSearchablePropertyDescriptors` from schema-registry; map `GET /:typeName/searchable-properties`.
- `server/lib/object-service.js` — Add `buildAttributeSearchFilter(searchableProperty, formSchema, searchTerm)` for single-attribute filter construction. Add `postFilterResultsBySubstring(entraResults, entraAttributeName, searchTerm)` for server-side substring matching. Modify `searchObjects` to accept an optional `attributeName` parameter: when provided, filter by that single attribute; when absent, preserve existing multi-attribute behavior. For boolean attributes, build an `eq` filter. For string attributes, build a `startsWith` filter and post-filter for substring match. For `identifier` searches, retrieve the group directly by ID.
- `server/routes/object-routes.js` — Extract the `attribute` query parameter from the request and pass it to `searchObjects`.

**Tests to add/modify:**
- `test/routes/types-routes.test.js` — Add test for `GET /api/types/organization/searchable-properties` verifying response shape and content.
- `test/lib/object-service.test.js` — Add tests for: (a) attribute-specific string search with substring post-filtering, (b) attribute-specific boolean search, (c) identifier search using direct retrieval, (d) backwards-compatible multi-attribute search when `attributeName` is omitted.
- `test/routes/object-routes.test.js` — Add test verifying the `attribute` query parameter is forwarded correctly.

**Acceptance criteria:**
- `GET /api/types/organization/searchable-properties` returns the expected JSON array.
- `GET /api/organization?search=term&attribute=name` filters by `name` only and applies substring post-filtering.
- `GET /api/organization?search=true&attribute=active` uses a boolean `eq` filter.
- `GET /api/organization?search=<guid>&attribute=identifier` retrieves directly by ID.
- `GET /api/organization?search=term` (no `attribute`) works exactly as before.
- All existing tests still pass.

---

## Step 3: SPA State, API Client, and Globalization

**Goal:** Add the client-side state management, API client function, and translation strings needed by the new UI components.

**Files to modify:**
- `client/src/lib/state.ts` — Add `searchableProperties: Array<SearchablePropertyDescriptor>` and `selectedSearchableProperty: SearchablePropertyDescriptor | null` to `ApplicationState`. Add the `SearchablePropertyDescriptor` interface (with `name`, `title`, `type` fields). Add action constants `ACTION_ON_SEARCHABLE_PROPERTIES_LOADED` and `ACTION_ON_SEARCHABLE_PROPERTY_SELECTED`. Add reducer functions for both. In `reduceTypeSelected`, reset `searchableProperties` to `[]` and `selectedSearchableProperty` to `null`. In `initializeState`, initialize both new fields.
- `client/src/lib/constants.ts` — Export the two new action constants.
- `client/src/lib/api-client.ts` — Add `fetchSearchableProperties(typeName)` function that calls `GET /api/types/:typeName/searchable-properties`. Modify `searchObjects` to accept an optional `attributeName` parameter and include it as the `attribute` query parameter when provided.
- `client/src/locales/common.json` — Add `LABEL_YES`, `LABEL_NO`, `PLACEHOLDER_SEARCHABLE_ATTRIBUTE`.

**Acceptance criteria:**
- `ApplicationState` includes the two new fields, initialized to `[]` and `null`.
- The two new actions correctly update state when dispatched.
- `reduceTypeSelected` resets the two new fields.
- `fetchSearchableProperties` is exported and calls the correct URL.
- `searchObjects("org", "term", "name")` produces a URL with `&attribute=name`.
- `searchObjects("org", "term")` (no attribute) produces the same URL as before.
- Translation keys `LABEL_YES`, `LABEL_NO`, and `PLACEHOLDER_SEARCHABLE_ATTRIBUTE` exist in `common.json`.
- The SPA compiles without errors.

---

## Step 4: SPA Components — SearchableAttributeSelector, SearchBar Changes, and App Layout

**Goal:** Build the `SearchableAttributeSelector` component, modify `SearchBar` for conditional rendering (text input vs. Yes/No combobox), and wire everything into `App.tsx`.

**Files to create:**
- `client/src/components/SearchableAttributeSelector.tsx` — A combobox that: is disabled when no type is selected; fetches searchable properties (via `fetchSearchableProperties`) when `state.selectedTypeName` changes; dispatches `ACTION_ON_SEARCHABLE_PROPERTIES_LOADED` with the results; displays property titles; on selection dispatches `ACTION_ON_SEARCHABLE_PROPERTY_SELECTED`. Receives the standard component props (`state`, `dispatchState`, `reference`, `translate`, `translations`).

**Files to modify:**
- `client/src/components/SearchBar.tsx` — Read `state.selectedSearchableProperty`. When its `type` is `"boolean"`, replace the `<Input>` with a `<Combobox>` listing `translate("LABEL_YES")` and `translate("LABEL_NO")`. Map the selected display value to `"true"` or `"false"` before calling `searchObjects`. Pass `state.selectedSearchableProperty.name` as the `attributeName` argument to `searchObjects` when a searchable property is selected. When no searchable property is selected, call `searchObjects` without `attributeName` (preserving current behavior).
- `client/src/App.tsx` — Import `SearchableAttributeSelector`. Insert it between `TypeSelector` and `SearchBar` in the toolbar `div`, passing the standard props.

**Acceptance criteria:**
- When a type is selected, the searchable attribute combobox populates with the type's searchable properties.
- Selecting a string property keeps the text input visible in the search bar.
- Selecting a boolean property replaces the text input with a Yes/No combobox.
- Clicking Search sends the correct `attribute` query parameter to the BFF.
- The boolean combobox sends `true` or `false` as the search term.
- When no searchable property is selected, search behaves as before (multi-attribute).
- Changing the selected type resets the searchable attribute selector and search bar.
- The SPA compiles and renders without errors.
