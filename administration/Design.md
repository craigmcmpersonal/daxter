# Daxter Administrative User Experience: Design

## Overview

Daxter is a delegated administration solution for Microsoft Entra External ID. This document describes the design of the administrative user experience, which consists of a Single Page Application (SPA) client and a Backend-for-Frontend (BFF) server. Administrators use the SPA to create, find, retrieve, and edit Daxter objects (such as organizations). Each Daxter object is persisted as a combination of an Entra External ID object and an Azure Storage Blob.

---

## Architecture

```
┌──────────────────────────┐
│        SPA (Client)      │
│  Vite + React + shadcn   │
│  MSAL Authentication     │
│  react-json-schema-forms │
└────────────┬─────────────┘
             │ HTTPS (JSON)
             │ Bearer token (MSAL)
┌────────────▼─────────────┐
│        BFF (Server)      │
│    Node Express.js       │
│  On-behalf-of flow       │
│  ETag concurrency        │
└──┬───────────────────┬───┘
   │                   │
   ▼                   ▼
┌──────────┐   ┌──────────────┐
│  Entra   │   │    Azure     │
│ External │   │   Storage    │
│    ID    │   │   (Blobs)    │
└──────────┘   └──────────────┘
```

---

## SPA (Client)

### Technology Stack
- Vite + React + TypeScript
- shadcn/ui design system with Tailwind CSS
- MSAL for authentication
- react-json-schema-forms (@rjsf) for rendering object forms

### Authentication

The SPA authenticates users via MSAL against the Entra External ID tenant identified in `client/.env`. On application load, the SPA initializes an MSAL `PublicClientApplication` instance configured with:

| Setting | Source |
|---|---|
| Tenant ID | `TENANT_IDENTIFIER` from `client/.env` |
| Client ID | `CLIENT_IDENTIFIER` from `client/.env` |
| Authority | `https://{TENANT_SUBDOMAIN}.ciamlogin.com/{TENANT_IDENTIFIER}` |
| Redirect URI | The SPA's origin |

When the user clicks "Sign In," the SPA initiates an MSAL interactive login. On success, the SPA acquires an access token scoped to the BFF's API. This token is included as a `Bearer` token in the `Authorization` header of every request to the BFF.

### Application State

Following the coding guidelines, the SPA does not use `React.useState` for application state. Instead, it uses `useReducer` with a state reducer defined in `src/lib/state.ts`.

The application state includes:

```typescript
interface ApplicationState {
    authenticatedUser: AuthenticatedUser | null;
    selectedTypeName: string | null;
    formSchema: RJSFSchema | null;
    uiSchema: UiSchema | null;
    searchResults: Array<SearchResult>;
    selectedObject: DaxterObject | null;
    selectedObjectETag: string | null;
    mode: "idle" | "searching" | "creating" | "editing";
    errorMessage: string | null;
}
```

Actions dispatched to the reducer include:

| Action | Payload | Effect |
|---|---|---|
| `ACTION_ON_SIGN_IN_COMPLETED` | `AuthenticatedUser` | Sets `authenticatedUser` |
| `ACTION_ON_SIGN_OUT_COMPLETED` | (none) | Clears `authenticatedUser` and resets state |
| `ACTION_ON_TYPE_SELECTED` | `string` (type name) | Sets `selectedTypeName`, `formSchema`, `uiSchema`; clears search results and selected object |
| `ACTION_ON_SEARCH_COMPLETED` | `Array<SearchResult>` | Sets `searchResults`, sets mode to `"idle"` |
| `ACTION_ON_OBJECT_SELECTED` | `{ object, etag }` | Sets `selectedObject`, `selectedObjectETag`, sets mode to `"editing"` |
| `ACTION_ON_CREATE_INITIATED` | (none) | Clears `selectedObject`, sets mode to `"creating"` |
| `ACTION_ON_OBJECT_SAVED` | `{ object, etag }` | Updates `selectedObject`, `selectedObjectETag`, sets mode to `"editing"` |
| `ACTION_ON_ERROR_OCCURRED` | `string` | Sets `errorMessage` |
| `ACTION_ON_ERROR_DISMISSED` | (none) | Clears `errorMessage` |

### Schema Discovery

On startup, the SPA requests the list of available Daxter types from the BFF via `GET /api/types`. The BFF responds with an array of type descriptors:

```json
[
    { "name": "organization", "title": "Organization" }
]
```

When the user selects a type from the combobox, the SPA requests the form schema and UI schema for that type from the BFF:

- `GET /api/types/{typeName}/form-schema` returns the JSON Schema for the form.
- `GET /api/types/{typeName}/ui-schema` returns the UI schema for the form.

The SPA stores both schemas in application state and passes them to the `@rjsf/shadcn` `Form` component.

### User Workflows

#### Searching for Objects

1. The user selects a Daxter type from the combobox.
2. The user enters a search term in the search input and clicks "Search."
3. The SPA sends `GET /api/{typeName}?search={term}` to the BFF.
4. The BFF returns an array of matching objects (identifier and searchable fields only).
5. The SPA displays the results as a list below the toolbar.

#### Creating an Object

1. The user selects a Daxter type and clicks "Create."
2. The SPA renders an empty `@rjsf` form using the form schema and UI schema for the selected type.
3. The user fills in the form and submits.
4. The SPA sends `POST /api/{typeName}` with the form data as the request body.
5. The BFF creates the Entra External ID object, extracts Entra-mapped properties from the JSON, stores the remaining JSON in Azure Storage, and returns the complete object with its identifier and ETag.
6. The SPA transitions to editing mode for the newly created object.

#### Editing an Object

1. The user selects an object from search results.
2. The SPA sends `GET /api/{typeName}/{identifier}` to the BFF.
3. The BFF retrieves the Entra External ID object and the Azure Storage Blob, merges them, and returns the complete JSON along with the ETag in the `ETag` response header.
4. The SPA renders the `@rjsf` form pre-populated with the object's data.
5. The user modifies the form and submits.
6. The SPA sends `PUT /api/{typeName}/{identifier}` with the form data and the `If-Match` header set to the previously received ETag.
7. The BFF validates the ETag, updates the Entra External ID object and Azure Storage Blob, and returns the updated object with a new ETag.
8. If the ETag is stale (HTTP 412), the SPA notifies the user that the object has been modified by another user and offers to reload.

### Component Structure

```
App
├── SignInButton
├── TypeSelector (Combobox)
├── SearchBar (Input + Button)
├── CreateButton
├── ErrorBanner
├── SearchResultsList
└── ObjectForm (@rjsf Form)
```

All components receive `state`, `dispatchState`, `reference`, `translate`, and `translations` as props, following the coding guidelines for state management and globalization.

### Globalization

All user-facing strings are defined in `src/locales/common.json` and accessed via `react-i18next`. Components use `translate("KEY_NAME")` to render localized text.

---

## BFF (Server)

### Technology Stack
- Node.js with Express.js
- JavaScript (no TypeScript, per `server/package.json` conventions)
- Azure Storage SDK (`@azure/storage-blob`)
- Microsoft Graph SDK (`@microsoft/microsoft-graph-client`) for Entra External ID operations
- MSAL Node (`@azure/msal-node`) for on-behalf-of token acquisition

### Project Structure

```
server/
├── .env
├── package.json
├── index.js                          # Express app setup, middleware, route registration
├── lib/
│   ├── constants.js                  # Named constants
│   ├── entra-external-id-client.js   # Entra External ID operations via Graph API
│   ├── schema-registry.js            # Loads and indexes schema files
│   ├── storage-client.js             # Azure Blob Storage operations
│   ├── object-service.js             # Business logic: CRUD orchestration
│   └── utilities.js                  # log(), warn(), report() functions
├── routes/
│   ├── types-routes.js               # GET /api/types, GET /api/types/:typeName/*
│   └── object-routes.js              # GET/POST/PUT /api/:typeName[/:identifier]
├── type-processors/
│   └── organization.js               # process(objectIdentifier) for organizations
```

### Authentication and Authorization

The BFF validates the `Authorization: Bearer {token}` header on every request. The token is the access token obtained by the SPA from MSAL. The BFF validates the token's signature, audience, and issuer against the Entra External ID tenant.

To call Microsoft Graph on behalf of the user, the BFF uses the MSAL on-behalf-of (OBO) flow to exchange the user's access token for a Graph API token.

### Schema Registry

On startup, the BFF scans the `schema/` directory for files matching `*-form-schema.json`. For each file found, it:

1. Loads and parses the JSON Schema.
2. Extracts the type name from the file name (e.g., `organization` from `organization-form-schema.json`).
3. Loads the corresponding UI schema (`*-ui-schema.json`) if present.
4. Indexes the `x-entra-external-id-type` value.
5. Indexes all properties that have `x-entra-external-id-object-attribute`, building a bidirectional mapping between Daxter property names and Entra attribute names.
6. Indexes all properties that have `x-searchable: true`.

This registry is used by the object service to determine how to split properties between Entra External ID and Azure Storage, and by the search logic to determine which fields to search.

### API Endpoints

#### `GET /api/types`

Returns the list of available Daxter types.

**Response:**
```json
[
    { "name": "organization", "title": "Organization" }
]
```

#### `GET /api/types/:typeName/form-schema`

Returns the JSON Schema for the specified type.

#### `GET /api/types/:typeName/ui-schema`

Returns the UI schema for the specified type.

#### `GET /api/:typeName?search=:term`

Searches for objects of the specified type. The BFF queries Entra External ID for objects whose searchable Entra attributes match the search term. Returns an array of summary objects containing the identifier and searchable fields.

**Response:**
```json
[
    { "identifier": "abc-123", "name": "Acme Corporation", "active": true }
]
```

#### `POST /api/:typeName`

Creates a new Daxter object.

**Request body:** The complete JSON object submitted by the form.

**Processing:**

1. Extract properties with `x-entra-external-id-object-attribute` mappings from the submitted JSON.
2. Create the Entra External ID object (e.g., a security group) with the extracted properties.
3. Retrieve the new object's identifier from Entra External ID.
4. Remove the Entra-mapped properties from the JSON.
5. Store the remaining JSON as an Azure Storage Blob named with the Entra object's identifier, in a container named after the type (e.g., `organization`).
6. Asynchronously invoke the type processor's `process(objectIdentifier)` function.
7. Return the complete merged object with the identifier and the Blob's ETag.

**Response:** The complete object JSON with `ETag` header.

#### `GET /api/:typeName/:identifier`

Retrieves a single Daxter object by identifier.

**Processing:**

1. Retrieve the Entra External ID object by identifier, reading only the attributes mapped in the schema.
2. Retrieve the Azure Storage Blob by identifier from the type's container.
3. Merge the Entra attributes (mapped back to Daxter property names) with the Blob JSON.
4. Return the merged JSON with the Blob's ETag in the response header.

**Response:** The complete object JSON with `ETag` header.

#### `PUT /api/:typeName/:identifier`

Updates an existing Daxter object.

**Request headers:** `If-Match: {etag}`

**Request body:** The complete JSON object submitted by the form.

**Processing:**

1. Verify the `If-Match` header is present.
2. Check the current ETag of the Azure Storage Blob against the `If-Match` value. If they do not match, return HTTP 412 Precondition Failed.
3. Acquire a lease on the Azure Storage Blob to prevent concurrent modifications.
4. Extract properties with `x-entra-external-id-object-attribute` mappings from the submitted JSON.
5. Update the Entra External ID object with the extracted properties.
6. Remove the Entra-mapped properties from the JSON.
7. Upload the remaining JSON to Azure Storage, overwriting the existing Blob, using the lease.
8. Release the lease.
9. Asynchronously invoke the type processor's `process(objectIdentifier)` function.
10. Return the complete merged object with the new ETag.

**Error responses:**

| Status | Condition |
|---|---|
| 412 Precondition Failed | ETag mismatch (stale update) |
| 409 Conflict | Lease acquisition failed (concurrent update in progress) |
| 404 Not Found | Object does not exist |

### Object Service

The object service (`lib/object-service.js`) contains the business logic for CRUD operations. It is independent of Express.js and can be tested without the framework. It depends on:

- `schema-registry.js` for property mappings.
- `entra-external-id-client.js` for Entra operations.
- `storage-client.js` for Blob operations.

Key functions:

| Function | Description |
|---|---|
| `createObject(typeName, objectData)` | Creates an Entra object and Blob; returns `{ object, etag }` |
| `retrieveObject(typeName, identifier)` | Retrieves and merges Entra + Blob data; returns `{ object, etag }` |
| `updateObject(typeName, identifier, objectData, etag)` | ETag-checked update of Entra + Blob; returns `{ object, etag }` |
| `searchObjects(typeName, searchTerm)` | Searches Entra objects by searchable attributes; returns array of summaries |

### Entra External ID Client

The Entra External ID client (`lib/entra-external-id-client.js`) wraps Microsoft Graph API calls. It provides:

| Function | Description |
|---|---|
| `createGroup(properties)` | Creates a security group with the given attributes |
| `updateGroup(identifier, properties)` | Updates an existing group's attributes |
| `retrieveGroup(identifier, attributeNames)` | Retrieves specific attributes of a group |
| `searchGroups(filterExpression, attributeNames)` | Searches groups using an OData filter |

The client uses the OBO token obtained from the user's access token to call the Graph API.

### Storage Client

The storage client (`lib/storage-client.js`) wraps Azure Blob Storage operations. It provides:

| Function | Description |
|---|---|
| `uploadBlob(containerName, blobName, content)` | Creates or overwrites a blob; returns the new ETag |
| `downloadBlob(containerName, blobName)` | Downloads a blob; returns `{ content, etag }` |
| `checkETag(containerName, blobName, etag)` | Returns `true` if the blob's current ETag matches |
| `acquireLease(containerName, blobName)` | Acquires a lease; returns the lease ID |
| `releaseLease(containerName, blobName, leaseId)` | Releases a lease |
| `uploadBlobWithLease(containerName, blobName, content, leaseId)` | Uploads with lease; returns the new ETag |

The client uses the connection string from `server/.env`.

### Type Processors

Each Daxter type has a corresponding processor module in `server/type-processors/`. The processor module exports a `process(objectIdentifier)` function that is called asynchronously after an object is created or updated.

By default, the processor does nothing. It serves as an extensibility point for type-specific post-processing logic (e.g., provisioning related resources, sending notifications).

```javascript
// server/type-processors/organization.js
const process = async (objectIdentifier) => {
    // Extensibility point for organization-specific processing.
};

module.exports = { process };
```

The BFF dynamically loads the processor module for a given type name. If no processor module exists for a type, the BFF skips post-processing silently.

### Property Splitting: Entra vs. Blob

The schema registry determines which properties belong to Entra External ID and which belong to Azure Storage. For the `organization` type, the split is:

**Stored in Entra External ID (via `x-entra-external-id-object-attribute`):**

| Daxter Property | Entra Attribute |
|---|---|
| `identifier` | `objectId` (read-only, assigned by Entra) |
| `name` | `displayName` |
| `description` | `description` |
| `active` | `extension_a3621bdf60864e98ace44f698ffe3ca9_active` |

**Stored in Azure Storage Blob (everything else):**
- `applications`
- `domains`
- `multifactorAuthenticationRequired`
- `claims`
- `identityProviderConfiguration`
- `applicationBranding`
- `triggerAPIs`
- `relyingPartyConfigurations`
- `contentDefinitions`
- `iconURL`
- `iconSVG`

### Azure Storage Container Naming

Each Daxter type has its own Azure Storage container. The container name is the type name in lowercase (e.g., `organization`). Within the container, each blob is named with the Entra object's identifier (the `objectId` of the group).

---

## Testing

### Integration Testing Strategy

Per the coding guidelines, integration tests must exercise real Azure Storage and real Entra External ID. The test environment uses:

- The `test/.env` connection string pointing to the `daxtertest` Azure Storage account.
- The same Entra External ID tenant (test objects are cleaned up after each test).

### Test Structure

```
test/
├── .env
├── test.js                             # Test runner entry point
├── lib/
│   ├── entra-external-id-client.test.js
│   ├── storage-client.test.js
│   ├── schema-registry.test.js
│   └── object-service.test.js
└── routes/
    ├── types-routes.test.js
    └── object-routes.test.js
```

### Key Test Scenarios

**Storage Client Tests:**
- Upload a blob and verify it can be downloaded with matching content.
- Verify ETag changes after an upload.
- Verify ETag check returns false for a stale ETag.
- Acquire and release a lease; verify concurrent lease acquisition fails.
- Clean up: delete all blobs created during the test.

**Entra External ID Client Tests:**
- Create a group and verify it can be retrieved.
- Update a group's attributes and verify the changes.
- Search for groups by display name.
- Clean up: delete all groups created during the test.

**Object Service Tests:**
- Create a Daxter object and verify the Entra/Blob property split.
- Retrieve a Daxter object and verify the merge produces the original data.
- Update a Daxter object with a valid ETag and verify success.
- Attempt an update with a stale ETag and verify HTTP 412.
- Search for objects and verify only searchable fields are returned.
- Clean up: delete all Entra objects and blobs created during the test.

**Route Tests (end-to-end via HTTP):**
- `GET /api/types` returns the expected type list.
- `POST /api/organization` creates an object and returns it with an ETag.
- `GET /api/organization/:id` retrieves the created object.
- `PUT /api/organization/:id` with valid ETag succeeds.
- `PUT /api/organization/:id` with stale ETag returns 412.
- `GET /api/organization?search=term` returns matching objects.
- Clean up: delete all test data after each test.

---

## Extensibility

The design supports adding new Daxter types without code changes in most layers:

1. Add a new `*-form-schema.json` and `*-ui-schema.json` to the `schema/` folder.
2. Optionally add a type processor module to `server/type-processors/`.
3. The schema registry automatically discovers the new type on startup.
4. The SPA automatically includes the new type in the type selector via `GET /api/types`.
5. The object service, storage client, and Entra client handle the new type generically based on schema metadata.
