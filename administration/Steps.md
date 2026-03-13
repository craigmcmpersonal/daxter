# Daxter Implementation Steps

Each step is scoped so that a team of Claude Code agents can complete it in a single session. Steps are ordered by dependency: later steps depend on earlier ones. Each step states what it produces, what it depends on, and the acceptance criteria.

---

## Step 1: Server Foundation — Utilities, Constants, and Express Skeleton

**Depends on:** Nothing

**Produces:**
- `server/lib/utilities.js` — `log()`, `warn()`, `report()` functions
- `server/lib/constants.js` — named constants for HTTP status codes, header names, content types, container naming conventions, and any other literals used across the server
- `server/index.js` — Express application setup: JSON body parsing, CORS middleware, error-handling middleware, and a health-check endpoint (`GET /api/health`). Route registration is stubbed with placeholder comments. The server reads its port from an environment variable or defaults to a constant.
- `server/package.json` — updated with dependencies: `express`, `dotenv`, `cors`

**Acceptance criteria:**
- `node server/index.js` starts without errors and responds to `GET /api/health` with HTTP 200.
- `log()`, `warn()`, and `report()` write to the console with distinguishable prefixes.
- No literals appear in product code outside of `constants.js` (except booleans and index integers).
- All coding guidelines are followed: no nested calls, no returned calls, `result` variable, explicit types via JSDoc where helpful, alphabetical ordering, 40-line function limit.

---

## Step 2: Schema Registry

**Depends on:** Step 1 (constants, utilities)

**Produces:**
- `server/lib/schema-registry.js` — On invocation, scans `../schema/` for `*-form-schema.json` files. For each file:
  - Parses the JSON Schema.
  - Extracts the type name from the file name.
  - Loads the matching `*-ui-schema.json` if it exists.
  - Indexes the `x-entra-external-id-type` value.
  - Builds a bidirectional property map: Daxter property name to/from Entra attribute name, for every property with `x-entra-external-id-object-attribute`.
  - Indexes properties with `x-searchable: true`.
  - Records `x-default` values.
- Exported functions:
  - `getTypeNames()` — returns array of `{ name, title }`.
  - `getFormSchema(typeName)` — returns the JSON Schema object.
  - `getUiSchema(typeName)` — returns the UI schema object.
  - `getEntraExternalIdType(typeName)` — returns the Entra object type string (e.g., `"group"`).
  - `getEntraPropertyMappings(typeName)` — returns the bidirectional property map.
  - `getSearchableProperties(typeName)` — returns array of `{ daxterPropertyName, entraAttributeName }`.
  - `getDefaultValues(typeName)` — returns a map of property names to default values.
- `test/lib/schema-registry.test.js` — Tests that exercise all exported functions against the existing `organization-form-schema.json` and `organization-ui-schema.json`.

**Acceptance criteria:**
- All tests pass.
- The registry correctly identifies `identifier`, `name`, `description`, and `active` as Entra-mapped properties for the `organization` type.
- The registry correctly identifies `name`, `identifier`, and `active` as searchable for the `organization` type.
- The registry returns `"group"` as the Entra External ID type for `organization`.
- Adding a new schema file pair to `schema/` causes the registry to discover it without code changes.

---

## Step 3: Storage Client and Integration Tests

**Depends on:** Step 1 (constants, utilities)

**Produces:**
- `server/lib/storage-client.js` — wraps `@azure/storage-blob`. Exported functions:
  - `uploadBlob(containerName, blobName, content)` — creates or overwrites; returns the new ETag.
  - `downloadBlob(containerName, blobName)` — returns `{ content, etag }`.
  - `deleteBlob(containerName, blobName)` — deletes a blob.
  - `checkETag(containerName, blobName, etag)` — returns boolean.
  - `acquireLease(containerName, blobName)` — returns lease ID.
  - `releaseLease(containerName, blobName, leaseId)` — releases lease.
  - `uploadBlobWithLease(containerName, blobName, content, leaseId)` — returns new ETag.
  - `ensureContainerExists(containerName)` — creates the container if it does not exist.
- `server/package.json` — updated with `@azure/storage-blob` dependency.
- `test/lib/storage-client.test.js` — integration tests using the `daxtertest` storage account from `test/.env`. Tests:
  - Upload, download, and verify content round-trips.
  - Verify ETag changes on upload.
  - Verify `checkETag` returns false for a stale ETag.
  - Acquire a lease, verify a second acquire fails, release the lease.
  - Upload with lease succeeds; upload without lease while leased fails.
  - All tests clean up (delete blobs and containers) after themselves.

**Acceptance criteria:**
- All integration tests pass against the live `daxtertest` storage account.
- No test artifacts remain in storage after tests complete.

---

## Step 4: Entra External ID Client and Integration Tests

**Depends on:** Step 1 (constants, utilities)

**Produces:**
- `server/lib/entra-external-id-client.js` — wraps Microsoft Graph API calls. Exported functions:
  - `createGroup(accessToken, properties)` — creates a security group; returns the created group object including `id`.
  - `updateGroup(accessToken, identifier, properties)` — updates group attributes.
  - `retrieveGroup(accessToken, identifier, attributeNames)` — retrieves specified attributes; returns attribute map.
  - `searchGroups(accessToken, filterExpression, attributeNames)` — searches using OData `$filter`; returns array of attribute maps.
  - `deleteGroup(accessToken, identifier)` — deletes a group.
- `server/package.json` — updated with `@microsoft/microsoft-graph-client` and `@azure/msal-node` dependencies.
- `test/lib/entra-external-id-client.test.js` — integration tests using the test tenant. Tests:
  - Create a group with `displayName` and `description`, verify it can be retrieved.
  - Update the group's `description`, verify the change.
  - Search by `displayName`, verify the created group appears.
  - Clean up: delete all groups created during the test.

**Acceptance criteria:**
- All integration tests pass against the live Entra External ID tenant.
- No test groups remain after tests complete.
- The client correctly handles extension attributes (e.g., `extension_a3621bdf60864e98ace44f698ffe3ca9_active`).

---

## Step 5: Object Service

**Depends on:** Steps 2, 3, 4 (schema registry, storage client, Entra client)

**Produces:**
- `server/lib/object-service.js` — framework-independent business logic. Exported functions:
  - `createObject(accessToken, typeName, objectData)` — splits properties per schema, creates Entra object, stores blob, returns `{ object, etag }`.
  - `retrieveObject(accessToken, typeName, identifier)` — retrieves from Entra and blob, merges, returns `{ object, etag }`.
  - `updateObject(accessToken, typeName, identifier, objectData, etag)` — checks ETag, acquires lease, updates Entra, updates blob, releases lease, returns `{ object, etag }`.
  - `searchObjects(accessToken, typeName, searchTerm)` — builds OData filter from searchable properties, queries Entra, returns array of summary objects.
- `server/type-processors/organization.js` — stub `process(objectIdentifier)` that does nothing.
- `test/lib/object-service.test.js` — integration tests:
  - Create an organization and verify the Entra group has `displayName`, `description`, `active`; verify the blob does not contain those properties but does contain `domains`, `applications`, etc.
  - Retrieve the organization and verify the merged result matches the original input.
  - Update with valid ETag; verify success and new ETag.
  - Update with stale ETag; verify rejection.
  - Search by name; verify results include only searchable fields.
  - Clean up all test data.

**Acceptance criteria:**
- All integration tests pass.
- Property splitting is correct: Entra-mapped properties are never in the blob; blob-only properties are never sent to Entra.
- ETag concurrency control works: stale updates are rejected.
- The type processor is invoked asynchronously after create and update (verified by adding a temporary side effect in the test).

---

## Step 6: BFF Routes and Authentication Middleware

**Depends on:** Steps 2, 5 (schema registry, object service)

**Produces:**
- `server/middleware/authentication.js` — Express middleware that:
  - Extracts the `Authorization: Bearer {token}` header.
  - Validates the token (signature, audience, issuer) against the Entra External ID tenant.
  - Attaches the validated token to `request` for downstream use by the object service (for OBO calls).
  - Returns HTTP 401 if the token is missing or invalid.
- `server/routes/types-routes.js` — Express router:
  - `GET /api/types` — returns type list from schema registry.
  - `GET /api/types/:typeName/form-schema` — returns form schema.
  - `GET /api/types/:typeName/ui-schema` — returns UI schema.
  - Returns HTTP 404 if the type name is not found in the registry.
- `server/routes/object-routes.js` — Express router:
  - `GET /api/:typeName` (with `?search=` query) — calls `searchObjects`.
  - `GET /api/:typeName/:identifier` — calls `retrieveObject`, sets `ETag` header.
  - `POST /api/:typeName` — calls `createObject`, sets `ETag` header, returns HTTP 201.
  - `PUT /api/:typeName/:identifier` — reads `If-Match` header, calls `updateObject`, sets `ETag` header. Returns HTTP 412 on stale ETag, HTTP 409 on lease conflict.
- `server/index.js` — updated to register both routers and the authentication middleware.
- `test/routes/types-routes.test.js` — tests for type listing and schema retrieval endpoints.
- `test/routes/object-routes.test.js` — end-to-end tests:
  - POST creates an object and returns it with ETag.
  - GET retrieves the created object.
  - PUT with valid ETag succeeds.
  - PUT with stale ETag returns 412.
  - GET with search returns matching results.
  - Clean up all test data.

**Acceptance criteria:**
- All route tests pass.
- Unauthenticated requests receive HTTP 401.
- The Express route handlers contain minimal logic: they authorize, delegate to the object service, and format the HTTP response.
- Error responses include meaningful messages.

---

## Step 7: SPA State Management, Globalization, and MSAL Authentication

**Depends on:** Nothing (client-side only; can be done in parallel with server steps)

**Produces:**
- `client/src/lib/state.ts` — state reducer with:
  - `ApplicationState` interface.
  - `initializeState()` function.
  - `reduceState(state, action)` function handling all actions defined in the design.
  - Action type constants exported for use by components.
- `client/src/lib/constants.ts` — named constants: resource file name, API base URL, action types (re-exported from state for convenience).
- `client/src/lib/authentication.ts` — MSAL `PublicClientApplication` configuration using `client/.env` values. Exported functions:
  - `signIn()` — initiates interactive login; returns `AuthenticatedUser`.
  - `signOut()` — clears MSAL session.
  - `acquireAccessToken()` — silently acquires an access token for BFF calls.
- `client/src/locales/common.json` — globalization resource file with keys for all user-facing strings (button labels, placeholders, error messages, headings).
- `client/package.json` — updated with `@azure/msal-browser`, `react-i18next`, `i18next` dependencies.
- `client/src/main.tsx` — updated to initialize `i18next` and wrap the app with the i18n provider.
- `client/src/App.tsx` — updated to use `useReducer` with `reduceState`/`initializeState`, `useRef`, and `useTranslation`, passing `state`, `dispatchState`, `reference`, `translate`, `translations` to child components.

**Acceptance criteria:**
- The app compiles and renders without errors.
- The state reducer handles all defined actions and returns correct new state for each.
- `signIn()` opens the MSAL popup/redirect flow (manual verification against the live tenant).
- All user-facing strings come from `common.json` via `translate()`.

---

## Step 8: SPA API Client and Components

**Depends on:** Steps 6, 7 (BFF routes available; SPA state and auth in place)

**Produces:**
- `client/src/lib/api-client.ts` — functions for calling the BFF, each attaching the Bearer token:
  - `fetchTypes()` — `GET /api/types`.
  - `fetchFormSchema(typeName)` — `GET /api/types/{typeName}/form-schema`.
  - `fetchUiSchema(typeName)` — `GET /api/types/{typeName}/ui-schema`.
  - `searchObjects(typeName, searchTerm)` — `GET /api/{typeName}?search={term}`.
  - `retrieveObject(typeName, identifier)` — `GET /api/{typeName}/{identifier}`, returns `{ object, etag }`.
  - `createObject(typeName, objectData)` — `POST /api/{typeName}`, returns `{ object, etag }`.
  - `updateObject(typeName, identifier, objectData, etag)` — `PUT /api/{typeName}/{identifier}` with `If-Match`, returns `{ object, etag }`.
- `client/src/components/SignInButton.tsx` — calls `signIn()`/`signOut()`, dispatches auth actions.
- `client/src/components/TypeSelector.tsx` — combobox populated from `fetchTypes()`, dispatches `ACTION_ON_TYPE_SELECTED`.
- `client/src/components/SearchBar.tsx` — input + button, calls `searchObjects()`, dispatches `ACTION_ON_SEARCH_COMPLETED`.
- `client/src/components/CreateButton.tsx` — dispatches `ACTION_ON_CREATE_INITIATED`.
- `client/src/components/ErrorBanner.tsx` — displays `state.errorMessage`, dismisses on click.
- `client/src/components/SearchResultsList.tsx` — renders search results, clicking a result calls `retrieveObject()` and dispatches `ACTION_ON_OBJECT_SELECTED`.
- `client/src/components/ObjectForm.tsx` — wraps `@rjsf/shadcn` `Form`. On submit, calls `createObject()` or `updateObject()` depending on `state.mode`. Dispatches `ACTION_ON_OBJECT_SAVED`. On HTTP 412, dispatches `ACTION_ON_ERROR_OCCURRED` with a stale-data message.
- `client/src/App.tsx` — updated to compose all components, fetches types on mount after sign-in.

**Acceptance criteria:**
- The full user workflow functions end-to-end: sign in, select type, search, view results, select an object, edit it, save it, create a new object.
- ETag conflict (HTTP 412) displays an error message to the user.
- All components receive props per the state management guidelines.
- All user-facing text comes from `translate()`.
- No framework code (Express, MSAL token validation) appears in business logic modules; no business logic appears in route handlers or React components.

---

## Step 9: End-to-End Verification and Polish

**Depends on:** All previous steps

**Produces:**
- Verification that the full system works end-to-end: SPA authenticates, communicates with BFF, BFF reads/writes Entra and Azure Storage.
- Any bug fixes discovered during end-to-end testing.
- `server/index.js` — updated to serve the SPA's built static files from `client/dist/` in production mode, so the BFF can serve both the API and the SPA.
- `client/vite.config.ts` — updated with a proxy configuration for `/api` requests to the BFF during development.
- Review of all code for compliance with coding guidelines: no nested calls, no returned calls, `result` variable, explicit types, alphabetical ordering, 40-line functions, no literals, proper import ordering.

**Acceptance criteria:**
- `npm run dev` in the client proxies API calls to the running server.
- `npm run build` produces a `client/dist/` that the server can serve.
- All existing tests pass.
- Code review confirms compliance with all coding guidelines in `CLAUDE.md`.
