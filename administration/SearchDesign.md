# Search Enhancement Design

## Overview

Today, the search feature applies a single free-text search term across all searchable string properties simultaneously using OData `startsWith` filters joined by `or`. The requirements call for:

1. Letting the user choose **which** searchable property to search by.
2. Supporting **substring** search for string properties (not just prefix/startsWith).
3. Replacing the text input with a Yes/No combobox when the selected property is boolean.

## Current Behavior

- The SPA sends `GET /api/:typeName?search=<term>` to the BFF.
- The BFF's `buildSearchFilter` in `object-service.js` iterates all searchable string properties and builds an OData filter: `startsWith(displayName,'term') or startsWith(otherAttr,'term')`.
- Boolean searchable properties (e.g., `active`) are skipped entirely.
- The SPA has no knowledge of which properties are searchable or what their types are.

## Design

### 1. New BFF Endpoint: Searchable Properties

**Endpoint:** `GET /api/types/:typeName/searchable-properties`

**Response:** An array of searchable property descriptors:

```json
[
  { "name": "identifier", "title": "Identifier", "type": "string" },
  { "name": "name", "title": "Name", "type": "string" },
  { "name": "active", "title": "Active", "type": "boolean" }
]
```

**Server changes:**

- **`schema-registry.js`:** Extend `indexSearchableProperties` to also capture each property's `type` (from the form schema) and its `description` or property name as `title`. The existing `searchablePropertiesByTypeName` map entries gain a `propertyType` field. Add a new exported function `getSearchablePropertyDescriptors(typeName)` that returns the array shown above.
- **`types-routes.js`:** Add a handler `handleGetSearchableProperties` mapped to `GET /:typeName/searchable-properties`. It calls `getSearchablePropertyDescriptors` from the schema registry and returns the result as JSON.
- **`constants.js`:** Add `SCHEMA_PROPERTY_TYPE = "type"` (the JSON Schema keyword for the property's data type).

### 2. BFF Search: Attribute-Specific Filtering

**Endpoint change:** `GET /api/:typeName?search=<term>&attribute=<daxterPropertyName>`

The new `attribute` query parameter identifies **which** searchable property to filter by. When provided:

- **String properties:** The OData filter will use `startsWith(<entraAttribute>, '<term>')`. Note: Microsoft Graph OData does not support native `contains` filtering on most attributes. To achieve substring matching ("any part of string value"), we will use the `$search` capability with `ConsistencyLevel: eventual` for directory objects, specifically using `"<entraAttribute>:<term>"` in the `$search` parameter. However, `$search` on groups is limited to `displayName` and `mailNickname`. For attributes where `$search` is not supported, we will fall back to `startsWith` and document this limitation. A more thorough substring search would require client-side post-filtering or indexing, which is out of scope for this iteration.

  **Revised approach for substring matching:** Since Microsoft Graph's `$search` for groups only supports `displayName` and `mailNickname`, and `$filter` only supports `startsWith` for strings, we will implement substring matching as follows:
  - Use `startsWith` as the OData filter (this is the best Graph API can do for most attributes).
  - After receiving results from Graph, apply a **server-side post-filter** using JavaScript `String.includes()` to achieve true substring matching on the selected attribute.
  - This means the initial Graph query may return a superset of results (all items whose attribute starts with any prefix), so we will query with a relaxed filter (`startsWith` with the first few characters of the search term, or retrieve all items of the type) and then filter in memory. For practical result sets this is acceptable; for very large directories, pagination and performance considerations apply.

  **Simplified practical approach:** Given the constraints of the Microsoft Graph API, we adopt the following strategy:
  - If the search term is at least 1 character, use `startsWith(<entraAttribute>, '<first character>')` as a broad OData filter, then post-filter results server-side with `value.toLowerCase().includes(searchTerm.toLowerCase())`.
  - If the attribute supports `$search` (i.e., `displayName`), use `$search` for better server-side matching.

- **Boolean properties:** The OData filter will use `<entraAttribute> eq <value>` where `<value>` is the literal `true` or `false` (mapped from the user's Yes/No selection).

**Server changes:**

- **`constants.js`:** Add:
  - `QUERY_PARAMETER_ATTRIBUTE = "attribute"`
  - `ODATA_FILTER_EQUALS_BOOLEAN_TEMPLATE = "{attributeName} eq {value}"`
  - `PROPERTY_TYPE_BOOLEAN = "boolean"`
- **`object-service.js`:**
  - Add a new function `buildAttributeSearchFilter(searchableProperty, formSchema, searchTerm)` that builds a filter for a single property based on its type.
  - Modify `searchObjects` to accept an optional `attributeName` parameter. When provided, it locates the matching searchable property, builds a single-attribute filter, queries Entra, and (for string properties) post-filters results for substring matching.
  - When `attributeName` is not provided, preserve the existing behavior (backwards compatibility).
- **`object-routes.js`:** In `handleSearchObjects`, extract the `attribute` query parameter and pass it to `searchObjects`.
- **`entra-external-id-client.js`:** No changes needed; the existing `searchGroups` function accepts any filter expression.

### 3. SPA: Searchable Attribute Selector Component

**New component:** `SearchableAttributeSelector.tsx`

A combobox placed between the `TypeSelector` and the `SearchBar` in `App.tsx`. It:

- Fetches searchable property descriptors from `GET /api/types/:typeName/searchable-properties` when a type is selected.
- Displays the property titles in a combobox.
- When a property is selected, dispatches a new state action to store the selected searchable property (name, title, type).
- The combobox is disabled when no type is selected.

### 4. SPA: Conditional Search Input

The `SearchBar` component is modified to inspect `state.selectedSearchableProperty`:

- **If the property type is `string` (or no property is selected):** Render the existing text `<Input>` as today.
- **If the property type is `boolean`:** Replace the `<Input>` with a `<Combobox>` listing two items: the translated strings for "Yes" and "No". When the user selects one and clicks Search, the SPA sends `search=true` or `search=false` (mapped from Yes/No) along with `attribute=<propertyName>`.

### 5. SPA: API Client Changes

**`api-client.ts`:**

- Add a new function `fetchSearchableProperties(typeName: string): Promise<Array<SearchablePropertyDescriptor>>` that calls the new BFF endpoint.
- Add a new interface `SearchablePropertyDescriptor` with `name`, `title`, and `type` fields.
- Modify `searchObjects` to accept an optional `attributeName` parameter and include it as the `attribute` query parameter.

### 6. SPA: State Changes

**`state.ts`:**

- Add to `ApplicationState`:
  - `searchableProperties: Array<SearchablePropertyDescriptor>` — the list of searchable properties for the selected type.
  - `selectedSearchableProperty: SearchablePropertyDescriptor | null` — the currently selected searchable property.
- Add new action constants:
  - `ACTION_ON_SEARCHABLE_PROPERTIES_LOADED` — stores the fetched searchable properties.
  - `ACTION_ON_SEARCHABLE_PROPERTY_SELECTED` — stores the user's chosen property.
- In `reduceTypeSelected`, reset `searchableProperties` to `[]` and `selectedSearchableProperty` to `null`.
- Add reducer functions for the two new actions.

### 7. SPA: Globalization

**`common.json`:** Add:

```json
"LABEL_YES": "Yes",
"LABEL_NO": "No",
"PLACEHOLDER_SEARCHABLE_ATTRIBUTE": "Search by..."
```

### 8. Layout in App.tsx

The updated toolbar order in `App.tsx`:

```
SignInButton | TypeSelector | SearchableAttributeSelector | SearchBar | CreateButton
```

All within the existing `<div className="flex items-center gap-2">`.

## File Change Summary

| File | Change |
|---|---|
| `server/lib/constants.js` | Add `QUERY_PARAMETER_ATTRIBUTE`, `ODATA_FILTER_EQUALS_BOOLEAN_TEMPLATE`, `PROPERTY_TYPE_BOOLEAN`, `SCHEMA_PROPERTY_TYPE` |
| `server/lib/schema-registry.js` | Extend searchable property indexing to include `propertyType` and `title`; add `getSearchablePropertyDescriptors` export |
| `server/routes/types-routes.js` | Add `GET /:typeName/searchable-properties` handler |
| `server/lib/object-service.js` | Add `buildAttributeSearchFilter`; modify `searchObjects` to accept `attributeName`; add post-filter for substring matching |
| `server/routes/object-routes.js` | Extract `attribute` query parameter; pass to `searchObjects` |
| `client/src/lib/api-client.ts` | Add `fetchSearchableProperties`; add `SearchablePropertyDescriptor` interface; modify `searchObjects` signature |
| `client/src/lib/state.ts` | Add `searchableProperties` and `selectedSearchableProperty` to state; add two new actions and reducers |
| `client/src/lib/constants.ts` | Export the two new action constants |
| `client/src/components/SearchableAttributeSelector.tsx` | New component: combobox for choosing a searchable attribute |
| `client/src/components/SearchBar.tsx` | Conditionally render text input or Yes/No combobox based on selected property type; pass `attributeName` to `searchObjects` |
| `client/src/App.tsx` | Insert `SearchableAttributeSelector` between `TypeSelector` and `SearchBar` |
| `client/src/locales/common.json` | Add `LABEL_YES`, `LABEL_NO`, `PLACEHOLDER_SEARCHABLE_ATTRIBUTE` |
| `test/routes/types-routes.test.js` | Add test for the new searchable-properties endpoint |
| `test/lib/object-service.test.js` | Add tests for attribute-specific search (string and boolean) and substring post-filtering |
| `test/lib/schema-registry.test.js` | Add tests for `getSearchablePropertyDescriptors` |

## Constraints and Limitations

- **Substring search is approximate.** Microsoft Graph does not support arbitrary `contains` filtering on most group attributes. The design uses `startsWith` at the Graph layer and post-filters in the BFF for true substring matching. For very large directories, this may not return all matches if Graph truncates results before the BFF can post-filter.
- **Only Entra-persisted properties are searchable**, per the requirements. Properties stored only in Azure Blob Storage cannot be searched through this mechanism.
- **The `identifier` property** (mapped to `objectId`) is searchable. For identifier searches, the BFF can use a direct `GET /groups/{id}` call instead of a filter, which is more efficient. This optimization is included: when the selected attribute is `identifier`, the BFF will retrieve the group by ID directly rather than using a filter expression.
