# Daxter: Delegated Administration for Microsoft Entra External ID

Daxter is a delegated administration solution for Microsoft Entra External ID. It enables administrators to create, find, retrieve, edit, and delete organizations and other object types that are represented in both Entra External ID and Azure Blob Storage.

## Architecture

```
+----------------------------+
|       SPA (Client)         |
|  Vite + React + TypeScript |
|  shadcn/ui + Tailwind CSS  |
|  MSAL Authentication       |
|  react-json-schema-forms   |
+-----------+----------------+
            | HTTPS (JSON)
            | Bearer token (MSAL)
+-----------v----------------+
|       BFF (Server)         |
|    Node.js + Express.js    |
|    On-behalf-of flow       |
|    ETag concurrency        |
+---+--------------------+---+
    |                    |
    v                    v
+----------+   +----------------+
|  Entra   |   |    Azure       |
| External |   |   Storage      |
|    ID    |   |   (Blobs)      |
+----------+   +----------------+
```

## Project Structure

```
administration/
  client/                         SPA (Vite + React + TypeScript)
    src/
      components/
        CreateButton.tsx          Initiates object creation
        ErrorBanner.tsx           Displays error messages
        ObjectForm.tsx            Renders @rjsf form for creating/editing/deleting objects
        SearchableAttributeSelector.tsx  Combobox for choosing a searchable attribute
        SearchBar.tsx             Search input (text or Yes/No combobox) and button
        SearchResultsList.tsx     Displays search results
        SignInButton.tsx          MSAL sign-in/sign-out
        TypeSelector.tsx          Combobox for selecting a Daxter type
        theme-provider.tsx        Theme context provider
        ui/                       shadcn/ui primitives
      lib/
        api-client.ts             HTTP client for BFF communication
        authentication.ts         MSAL configuration and token acquisition
        constants.ts              Named constants
        globalization.ts          i18next initialization
        state.ts                  Application state reducer (useReducer pattern)
        utils.ts                  Utility functions
      locales/
        common.json               Translation strings
      App.tsx                     Root component
      main.tsx                    Vite entry point
    .env                          Client environment variables
    package.json

  server/                         BFF (Node.js + Express.js + JavaScript)
    lib/
      constants.js                Named constants
      entra-external-id-client.js Entra External ID operations via Microsoft Graph
      object-service.js           Business logic: CRUD+D orchestration
      schema-registry.js          Loads and indexes schema files at startup
      storage-client.js           Azure Blob Storage operations
      utilities.js                log(), warn(), report() functions
    middleware/
      authentication.js           JWT bearer token validation
    routes/
      object-routes.js            DELETE/GET/POST/PUT /api/:typeName[/:identifier]
      types-routes.js             GET /api/types, GET /api/types/:typeName/*
    type-processors/
      organization.js             Post-save extensibility point for organizations
    .env                          Server environment variables
    index.js                      Express application setup and entry point
    package.json

  schema/                         Object type definitions
    organization-form-schema.json JSON Schema with Entra mapping metadata
    organization-ui-schema.json   UI rendering hints for @rjsf

  test/                           Integration tests
    lib/
      entra-external-id-client.test.js
      object-service.test.js
      schema-registry.test.js
      storage-client.test.js
    routes/
      object-routes.test.js
      types-routes.test.js
    .env                          Test environment variables
```

## SPA (Client)

The SPA is a Vite + React + TypeScript application using the shadcn/ui design system with Tailwind CSS.

### Authentication

Users authenticate via MSAL against the Entra External ID tenant. On sign-in, the SPA acquires an access token scoped to the BFF's API and includes it as a Bearer token in all requests.

### State Management

The SPA uses `useReducer` with a centralized state reducer defined in `src/lib/state.ts`. All components receive `state`, `dispatchState`, `reference`, `translate`, and `translations` as props. Actions include:

| Action | Effect |
|---|---|
| `ACTION_ON_SIGN_IN_COMPLETED` | Sets the authenticated user |
| `ACTION_ON_SIGN_OUT_COMPLETED` | Clears authentication and resets state |
| `ACTION_ON_TYPE_SELECTED` | Loads the selected type's schemas; resets searchable properties and selection |
| `ACTION_ON_SEARCHABLE_PROPERTIES_LOADED` | Stores the searchable property descriptors for the selected type |
| `ACTION_ON_SEARCHABLE_PROPERTY_SELECTED` | Stores the user's chosen searchable property |
| `ACTION_ON_SEARCH_COMPLETED` | Populates search results |
| `ACTION_ON_OBJECT_SELECTED` | Loads an object for editing |
| `ACTION_ON_CREATE_INITIATED` | Clears form for new object creation |
| `ACTION_ON_OBJECT_DELETED` | Removes the deleted object from search results and returns to idle mode |
| `ACTION_ON_OBJECT_SAVED` | Updates state after a successful save |
| `ACTION_ON_ERROR_OCCURRED` | Sets an error message |
| `ACTION_ON_ERROR_DISMISSED` | Clears the error message |

### Searchable Attribute Selection

When a type is selected, the SPA fetches the type's searchable property descriptors from the BFF and populates the `SearchableAttributeSelector` combobox. Each descriptor includes the property's `name`, `title`, and `type` (string or boolean). The user can select a specific property to search by, which enables attribute-specific filtering:

- **String properties:** The search bar displays a text input. The search term and selected attribute name are sent to the BFF, which applies a `startsWith` OData filter on the corresponding Entra attribute and then post-filters results server-side for true substring matching.
- **Boolean properties:** The search bar replaces the text input with a Yes/No combobox. The selected value is sent as `true` or `false` to the BFF, which applies an `eq` OData filter.
- **No property selected:** The search behaves as before, applying the search term across all searchable string properties simultaneously.

The toolbar order is: `SignInButton | TypeSelector | SearchableAttributeSelector | SearchBar | CreateButton`.

### Schema-Driven Forms

The SPA renders forms dynamically using react-json-schema-forms (`@rjsf/shadcn`). Form schemas and UI schemas are fetched from the BFF at runtime, allowing new object types to be added without client code changes.

### Globalization

All user-facing strings are defined in `src/locales/common.json` and accessed via `react-i18next`.

## BFF (Server)

The BFF is a Node.js Express.js JavaScript web service. It validates bearer tokens, proxies requests to Entra External ID and Azure Blob Storage, and enforces ETag-based optimistic concurrency.

### API Endpoints

| Endpoint | Description |
|---|---|
| `GET /api/health` | Health check (unauthenticated) |
| `GET /api/types` | Lists available Daxter types |
| `GET /api/types/:typeName/form-schema` | Returns the JSON Schema for a type |
| `GET /api/types/:typeName/ui-schema` | Returns the UI schema for a type |
| `GET /api/types/:typeName/searchable-properties` | Returns searchable property descriptors (name, title, type) |
| `GET /api/:typeName?search=:term&attribute=:name` | Searches for objects, optionally filtered by a single searchable attribute |
| `POST /api/:typeName` | Creates a new object |
| `GET /api/:typeName/:identifier` | Retrieves a single object |
| `PUT /api/:typeName/:identifier` | Updates an object (requires `If-Match` header) |
| `DELETE /api/:typeName/:identifier` | Deletes an object from both Entra External ID and Azure Blob Storage |

### Property Splitting

Each Daxter object's properties are split between Entra External ID and Azure Blob Storage based on `x-entra-external-id-object-attribute` metadata in the form schema. Properties mapped to Entra attributes are persisted to Entra External ID and excluded from the blob JSON. On retrieval, properties from both sources are merged into a single JSON object.

### Concurrency Control

Updates use ETag-based optimistic concurrency. The `PUT` endpoint checks the blob's current ETag against the `If-Match` header, acquires a lease on the blob to prevent concurrent writes, updates Entra External ID, updates the blob, and releases the lease. A stale ETag results in HTTP 412.

### Deletion

The `DELETE` endpoint removes an object from both Entra External ID and Azure Blob Storage. The Entra object is deleted first; if that succeeds but the blob deletion fails, the blob becomes orphaned, which is safer than the reverse (an Entra object referencing a missing blob could cause security issues). In the SPA, a Delete button with a confirmation dialog appears when editing an existing object.

### Schema Registry

On startup, the BFF scans the `schema/` directory for `*-form-schema.json` files and builds an index of type metadata, Entra attribute mappings, and searchable fields. The registry also exposes `getSearchablePropertyDescriptors(typeName)`, which returns an array of property descriptors including each property's name, title, and JSON Schema type, used by the searchable-properties endpoint.

### Type Processors

Each type may have a corresponding module in `server/type-processors/` that exports a `process(objectIdentifier)` function. This function is called asynchronously after an object is created or updated, providing a type-specific extensibility point.

## Schema

Object types are defined by JSON Schema files in the `schema/` directory. Each type has a form schema (`*-form-schema.json`) and an optional UI schema (`*-ui-schema.json`). Custom schema extensions include:

| Extension | Purpose |
|---|---|
| `x-entra-external-id-type` | The Entra External ID object type (e.g., `group`) |
| `x-entra-external-id-object-attribute` | Maps a property to an Entra attribute |
| `x-searchable` | Marks a property as searchable |
| `x-default` | Default value for a property |

## Testing

Integration tests exercise real Azure Storage and real Entra External ID. The test environment uses a separate Azure Storage account (`daxtertest`) with credentials in `test/.env`. Test objects are cleaned up after each test run.

Tests cover the storage client, Entra External ID client, schema registry, object service, and HTTP routes.

## Extensibility

New Daxter types can be added without code changes in most layers:

1. Add `*-form-schema.json` and `*-ui-schema.json` to the `schema/` directory.
2. Optionally add a type processor module to `server/type-processors/`.
3. The schema registry discovers the new type on startup.
4. The SPA includes the new type in the type selector automatically.
5. The object service, storage client, and Entra client handle the new type generically.
