# Delete Feature Design

## Overview

Add the ability to delete a Daxter object from both Entra External ID and Azure Blob Storage. A delete button appears in the ObjectForm header to the right of the submit button, visible only when editing an existing object.

## User Experience

1. The user selects an object from the search results (entering edit mode).
2. A **Delete** button appears to the right of the Submit button in the ObjectForm header.
3. The user clicks Delete.
4. A confirmation dialog asks: "Are you sure you want to delete this object?"
5. On confirmation, the SPA calls the BFF to delete the object.
6. On success, the deleted object is removed from the search results and the form is cleared (mode returns to idle).
7. On failure, an error banner is displayed.

The Delete button is not shown when creating a new object.

## Client Changes

### Localization (`client/src/locales/common.json`)

Add the following keys:

| Key | Value |
|---|---|
| `BUTTON_DELETE` | `"Delete"` |
| `DIALOG_DELETE_TITLE` | `"Confirm deletion"` |
| `DIALOG_DELETE_DESCRIPTION` | `"Are you sure you want to delete this object? This action cannot be undone."` |
| `DIALOG_DELETE_CONFIRM` | `"Delete"` |
| `DIALOG_DELETE_CANCEL` | `"Cancel"` |

### API Client (`client/src/lib/api-client.ts`)

Add a `deleteObject` function following the existing pattern:

```
deleteObject(typeName, identifier)
```

- Method: `DELETE`
- URL: `/api/{typeName}/{identifier}`
- Headers: `Authorization: Bearer {token}`
- Returns: void on success (HTTP 200)
- On failure: returns `{ error: string }`

### State (`client/src/lib/state.ts`)

Add a new action constant:

- `ACTION_ON_OBJECT_DELETED`

Add a reducer case for `ACTION_ON_OBJECT_DELETED`:

- Set `mode` to `"idle"`.
- Clear `selectedObject`, `selectedObjectETag`, and `selectedObjectIdentifier`.
- Remove the deleted object from `searchResults` by filtering out the entry whose identifier matches the payload.

### ObjectForm Component (`client/src/components/ObjectForm.tsx`)

- Add a Delete button to the right of the Submit button, rendered only when `mode` is `MODE_EDITING`.
- Use shadcn/ui `AlertDialog` for confirmation (already available via the ui primitives).
- On confirmation, call `deleteObject(typeName, identifier)` from the API client.
- On success, dispatch `ACTION_ON_OBJECT_DELETED` with the identifier as payload.
- On failure, dispatch `ACTION_ON_ERROR_OCCURRED` with the error message.
- The Delete button should use a destructive variant styling to visually distinguish it from the Submit button.

## Server Changes

### Constants (`server/lib/constants.js`)

Add:

- `ERROR_MESSAGE_DELETE_FAILED` = `"Failed to delete the object."`

### Object Routes (`server/routes/object-routes.js`)

Add a new route:

```
DELETE /api/:typeName/:identifier
```

Handler: `handleDeleteObject`

- Validate the type exists using `typeExists(typeName)`.
- Extract the access token from `request[REQUEST_PROPERTY_ACCESS_TOKEN]`.
- Call `objectService.deleteObject(accessToken, typeName, identifier)`.
- Return HTTP 200 on success.
- On error, determine status code and message using the existing `determineErrorStatusCode` and `determineErrorMessage` helpers.

### Object Service (`server/lib/object-service.js`)

Add a `deleteObject` function:

```
deleteObject(accessToken, typeName, identifier)
```

The function:

1. Looks up the Entra External ID type for the Daxter type using `getEntraExternalIdType(typeName)`.
2. Deletes the Entra External ID object. For type `"group"`, calls `entraExternalIdClient.deleteGroup(accessToken, identifier)`.
3. Deletes the Azure Storage blob by calling `storageClient.deleteBlob(containerName, identifier)`, where `containerName` is determined by the type name.
4. Returns void on success.

The Entra object is deleted first. If the Entra deletion succeeds but the blob deletion fails, the blob becomes orphaned, which is safer than the reverse (an Entra object referencing a missing blob). Orphaned blobs can be cleaned up later; orphaned Entra groups could cause security issues.

### Existing Infrastructure

The following functions already exist and require no changes:

- `storageClient.deleteBlob(containerName, blobName)` in `server/lib/storage-client.js`
- `entraExternalIdClient.deleteGroup(accessToken, identifier)` in `server/lib/entra-external-id-client.js`

## Testing

### Integration Tests

Add tests to `test/lib/object-service.test.js`:

- **Delete an existing object**: Create an object, delete it, verify it is gone from both Entra and Azure Storage.
- **Delete a nonexistent object**: Attempt to delete an object that does not exist, verify appropriate error handling.

Add tests to `test/routes/object-routes.test.js`:

- **DELETE route returns 200**: Create an object, delete it via the route, verify 200 response.
- **DELETE route returns 404 for unknown type**: Send a delete request for a nonexistent type, verify 404.
- **DELETE route returns appropriate error for nonexistent object**: Send a delete request for a nonexistent identifier.

Existing tests for `storage-client.deleteBlob` and `entraExternalIdClient.deleteGroup` should already exist or be added to their respective test files.

All test objects must be cleaned up after each test run.

## Ordering of Deletion

| Step | Action | Failure Impact |
|---|---|---|
| 1 | Delete Entra External ID object | No side effects; operation is atomic |
| 2 | Delete Azure Storage blob | Orphaned blob only; no security impact |

This ordering ensures that on partial failure, the system errs on the side of removing the security-relevant Entra object first.

## Summary of Files Changed

| File | Change |
|---|---|
| `client/src/locales/common.json` | Add delete-related translation keys |
| `client/src/lib/api-client.ts` | Add `deleteObject` function |
| `client/src/lib/state.ts` | Add `ACTION_ON_OBJECT_DELETED` constant and reducer case |
| `client/src/components/ObjectForm.tsx` | Add Delete button with confirmation dialog |
| `server/lib/constants.js` | Add `ERROR_MESSAGE_DELETE_FAILED` |
| `server/routes/object-routes.js` | Add `DELETE /api/:typeName/:identifier` route |
| `server/lib/object-service.js` | Add `deleteObject` function |
| `test/lib/object-service.test.js` | Add delete integration tests |
| `test/routes/object-routes.test.js` | Add delete route tests |
