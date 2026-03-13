import type { RJSFSchema, UiSchema } from "@rjsf/utils";

const MODE_CREATING = "creating" as const;
const MODE_EDITING = "editing" as const;
const MODE_IDLE = "idle" as const;

export const ACTION_ON_CREATE_INITIATED: string = "ACTION_ON_CREATE_INITIATED";
export const ACTION_ON_ERROR_DISMISSED: string = "ACTION_ON_ERROR_DISMISSED";
export const ACTION_ON_ERROR_OCCURRED: string = "ACTION_ON_ERROR_OCCURRED";
export const ACTION_ON_OBJECT_DELETED: string = "ACTION_ON_OBJECT_DELETED";
export const ACTION_ON_OBJECT_SAVED: string = "ACTION_ON_OBJECT_SAVED";
export const ACTION_ON_OBJECT_SELECTED: string = "ACTION_ON_OBJECT_SELECTED";
export const ACTION_ON_SEARCH_COMPLETED: string = "ACTION_ON_SEARCH_COMPLETED";
export const ACTION_ON_SEARCHABLE_PROPERTIES_LOADED: string = "ACTION_ON_SEARCHABLE_PROPERTIES_LOADED";
export const ACTION_ON_SEARCHABLE_PROPERTY_SELECTED: string = "ACTION_ON_SEARCHABLE_PROPERTY_SELECTED";
export const ACTION_ON_SIGN_IN_COMPLETED: string = "ACTION_ON_SIGN_IN_COMPLETED";
export const ACTION_ON_SIGN_OUT_COMPLETED: string = "ACTION_ON_SIGN_OUT_COMPLETED";
export const ACTION_ON_TYPE_SELECTED: string = "ACTION_ON_TYPE_SELECTED";

export interface ApplicationState {
    readonly authenticatedUser: AuthenticatedUser | null;
    readonly errorMessage: string | null;
    readonly formSchema: RJSFSchema | null;
    readonly mode: "idle" | "searching" | "creating" | "editing";
    readonly searchableProperties: Array<SearchablePropertyDescriptor>;
    readonly searchResults: Array<SearchResult>;
    readonly selectedObject: DaxterObject | null;
    readonly selectedObjectETag: string | null;
    readonly selectedObjectIdentifier: string | null;
    readonly selectedSearchableProperty: SearchablePropertyDescriptor | null;
    readonly selectedTypeName: string | null;
    readonly uiSchema: UiSchema | null;
}

export interface AuthenticatedUser {
    readonly accountIdentifier: string;
    readonly displayName: string;
    readonly username: string;
}

export type DaxterObject = Record<string, unknown>;

export interface ObjectPayload {
    readonly etag: string;
    readonly object: DaxterObject;
}

export interface ObjectSelectionPayload {
    readonly identifier: string;
    readonly objectPayload: ObjectPayload;
}

export interface SearchablePropertyDescriptor {
    readonly name: string;
    readonly title: string;
    readonly type: string;
}

export interface SearchResult {
    readonly identifier: string;
    readonly [key: string]: unknown;
}

export interface StateAction {
    readonly payload?: unknown;
    readonly type: string;
}

export interface TypeSelectionPayload {
    readonly formSchema: RJSFSchema;
    readonly selectedTypeName: string;
    readonly uiSchema: UiSchema;
}

export function initializeState(): ApplicationState {
    const result: ApplicationState = {
        authenticatedUser: null,
        errorMessage: null,
        formSchema: null,
        mode: MODE_IDLE,
        searchableProperties: [],
        searchResults: [],
        selectedObject: null,
        selectedObjectETag: null,
        selectedObjectIdentifier: null,
        selectedSearchableProperty: null,
        selectedTypeName: null,
        uiSchema: null,
    };
    return result;
}

export function reduceState(state: ApplicationState, action: StateAction): ApplicationState {
    let result: ApplicationState;
    switch (action.type) {
        case ACTION_ON_CREATE_INITIATED:
            result = reduceCreateInitiated(state);
            break;
        case ACTION_ON_ERROR_DISMISSED:
            result = reduceErrorDismissed(state);
            break;
        case ACTION_ON_ERROR_OCCURRED:
            result = reduceErrorOccurred(state, action);
            break;
        case ACTION_ON_OBJECT_DELETED:
            result = reduceObjectDeleted(state, action);
            break;
        case ACTION_ON_OBJECT_SAVED:
            result = reduceObjectSaved(state, action);
            break;
        case ACTION_ON_OBJECT_SELECTED:
            result = reduceObjectSelected(state, action);
            break;
        case ACTION_ON_SEARCH_COMPLETED:
            result = reduceSearchCompleted(state, action);
            break;
        case ACTION_ON_SEARCHABLE_PROPERTIES_LOADED:
            result = reduceSearchablePropertiesLoaded(state, action);
            break;
        case ACTION_ON_SEARCHABLE_PROPERTY_SELECTED:
            result = reduceSearchablePropertySelected(state, action);
            break;
        case ACTION_ON_SIGN_IN_COMPLETED:
            result = reduceSignInCompleted(state, action);
            break;
        case ACTION_ON_SIGN_OUT_COMPLETED:
            result = initializeState();
            break;
        case ACTION_ON_TYPE_SELECTED:
            result = reduceTypeSelected(state, action);
            break;
        default:
            result = state;
            break;
    }
    return result;
}

function reduceCreateInitiated(state: ApplicationState): ApplicationState {
    const result: ApplicationState = {
        ...state,
        mode: MODE_CREATING,
        selectedObject: null,
        selectedObjectETag: null,
        selectedObjectIdentifier: null,
    };
    return result;
}

function reduceErrorDismissed(state: ApplicationState): ApplicationState {
    const result: ApplicationState = { ...state, errorMessage: null };
    return result;
}

function reduceErrorOccurred(state: ApplicationState, action: StateAction): ApplicationState {
    const errorMessage: string = action.payload as string;
    const result: ApplicationState = { ...state, errorMessage: errorMessage };
    return result;
}

function reduceObjectDeleted(state: ApplicationState, action: StateAction): ApplicationState {
    const deletedIdentifier: string = action.payload as string;
    const filteredSearchResults: Array<SearchResult> = state.searchResults.filter(
        (item: SearchResult) => item.identifier !== deletedIdentifier
    );
    const result: ApplicationState = {
        ...state,
        mode: MODE_IDLE,
        searchResults: filteredSearchResults,
        selectedObject: null,
        selectedObjectETag: null,
        selectedObjectIdentifier: null,
    };
    return result;
}

function reduceObjectSaved(state: ApplicationState, action: StateAction): ApplicationState {
    const objectPayload: ObjectPayload = action.payload as ObjectPayload;
    const result: ApplicationState = {
        ...state,
        mode: MODE_EDITING,
        selectedObject: objectPayload.object,
        selectedObjectETag: objectPayload.etag,
    };
    return result;
}

function reduceObjectSelected(state: ApplicationState, action: StateAction): ApplicationState {
    const selectionPayload: ObjectSelectionPayload = action.payload as ObjectSelectionPayload;
    const result: ApplicationState = {
        ...state,
        mode: MODE_EDITING,
        selectedObject: selectionPayload.objectPayload.object,
        selectedObjectETag: selectionPayload.objectPayload.etag,
        selectedObjectIdentifier: selectionPayload.identifier,
    };
    return result;
}

function reduceSearchCompleted(state: ApplicationState, action: StateAction): ApplicationState {
    const searchResults: Array<SearchResult> = action.payload as Array<SearchResult>;
    const result: ApplicationState = {
        ...state,
        mode: MODE_IDLE,
        searchResults: searchResults,
        selectedObject: null,
        selectedObjectETag: null,
        selectedObjectIdentifier: null,
    };
    return result;
}

function reduceSearchablePropertiesLoaded(state: ApplicationState, action: StateAction): ApplicationState {
    const searchableProperties: Array<SearchablePropertyDescriptor> = action.payload as Array<SearchablePropertyDescriptor>;
    const result: ApplicationState = {
        ...state,
        searchableProperties: searchableProperties,
    };
    return result;
}

function reduceSearchablePropertySelected(state: ApplicationState, action: StateAction): ApplicationState {
    const selectedSearchableProperty: SearchablePropertyDescriptor | null = action.payload as SearchablePropertyDescriptor | null;
    const result: ApplicationState = {
        ...state,
        selectedSearchableProperty: selectedSearchableProperty,
    };
    return result;
}

function reduceSignInCompleted(state: ApplicationState, action: StateAction): ApplicationState {
    const authenticatedUser: AuthenticatedUser = action.payload as AuthenticatedUser;
    const result: ApplicationState = {
        ...state,
        authenticatedUser: authenticatedUser,
    };
    return result;
}

function reduceTypeSelected(state: ApplicationState, action: StateAction): ApplicationState {
    const typePayload: TypeSelectionPayload = action.payload as TypeSelectionPayload;
    const result: ApplicationState = {
        ...state,
        formSchema: typePayload.formSchema,
        mode: MODE_IDLE,
        searchableProperties: [],
        searchResults: [],
        selectedObject: null,
        selectedObjectETag: null,
        selectedObjectIdentifier: null,
        selectedSearchableProperty: null,
        selectedTypeName: typePayload.selectedTypeName,
        uiSchema: typePayload.uiSchema,
    };
    return result;
}
