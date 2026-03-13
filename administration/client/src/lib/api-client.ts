import { acquireAccessToken } from "@/lib/authentication";
import { API_BASE_URL } from "@/lib/constants";
import type { DaxterObject, ObjectPayload, SearchablePropertyDescriptor, SearchResult } from "@/lib/state";

const CONTENT_TYPE_HEADER: string = "Content-Type";
const CONTENT_TYPE_JSON: string = "application/json";
const HEADER_AUTHORIZATION: string = "Authorization";
const HEADER_BEARER_PREFIX: string = "Bearer ";
const HEADER_ETAG: string = "etag";
const HEADER_IF_MATCH: string = "If-Match";
const HTTP_METHOD_DELETE: string = "DELETE";
const HTTP_METHOD_POST: string = "POST";
const HTTP_METHOD_PUT: string = "PUT";
const PATH_FORM_SCHEMA: string = "/form-schema";
const PATH_SEARCHABLE_PROPERTIES: string = "/searchable-properties";
const PATH_TYPES: string = "/types";
const PATH_UI_SCHEMA: string = "/ui-schema";
const QUERY_PARAMETER_ATTRIBUTE: string = "attribute";
const QUERY_PARAMETER_SEARCH: string = "search";
const STATUS_CODE_PRECONDITION_FAILED: number = 412;

export interface TypeDescriptor {
    readonly name: string;
    readonly title: string;
}

async function buildAuthorizationHeaders(): Promise<Record<string, string>> {
    const accessToken: string = await acquireAccessToken();
    const result: Record<string, string> = {
        [HEADER_AUTHORIZATION]: HEADER_BEARER_PREFIX + accessToken,
    };
    return result;
}

export async function deleteObject(
    typeName: string,
    identifier: string
): Promise<void> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + "/" + typeName + "/" + identifier;
    const response: Response = await fetch(url, {
        headers: authorizationHeaders,
        method: HTTP_METHOD_DELETE,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
}

export async function createObject(
    typeName: string,
    objectData: DaxterObject
): Promise<ObjectPayload> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + "/" + typeName;
    const response: Response = await fetch(url, {
        body: JSON.stringify(objectData),
        headers: {
            ...authorizationHeaders,
            [CONTENT_TYPE_HEADER]: CONTENT_TYPE_JSON,
        },
        method: HTTP_METHOD_POST,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const object: DaxterObject = await response.json();
    const etag: string = response.headers.get(HEADER_ETAG) ?? "";
    const result: ObjectPayload = { etag: etag, object: object };
    return result;
}

export async function fetchFormSchema(typeName: string): Promise<Record<string, unknown>> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + PATH_TYPES + "/" + typeName + PATH_FORM_SCHEMA;
    const response: Response = await fetch(url, {
        headers: authorizationHeaders,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const result: Record<string, unknown> = await response.json();
    return result;
}

export async function fetchSearchableProperties(
    typeName: string
): Promise<Array<SearchablePropertyDescriptor>> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + PATH_TYPES + "/" + typeName + PATH_SEARCHABLE_PROPERTIES;
    const response: Response = await fetch(url, {
        headers: authorizationHeaders,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const result: Array<SearchablePropertyDescriptor> = await response.json();
    return result;
}

export async function fetchTypes(): Promise<Array<TypeDescriptor>> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + PATH_TYPES;
    const response: Response = await fetch(url, {
        headers: authorizationHeaders,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const result: Array<TypeDescriptor> = await response.json();
    return result;
}

export async function fetchUiSchema(typeName: string): Promise<Record<string, unknown>> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + PATH_TYPES + "/" + typeName + PATH_UI_SCHEMA;
    const response: Response = await fetch(url, {
        headers: authorizationHeaders,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const result: Record<string, unknown> = await response.json();
    return result;
}

export async function retrieveObject(
    typeName: string,
    identifier: string
): Promise<ObjectPayload> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + "/" + typeName + "/" + identifier;
    const response: Response = await fetch(url, {
        headers: authorizationHeaders,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const object: DaxterObject = await response.json();
    const etag: string = response.headers.get(HEADER_ETAG) ?? "";
    const result: ObjectPayload = { etag: etag, object: object };
    return result;
}

export async function searchObjects(
    typeName: string,
    searchTerm: string,
    attributeName?: string
): Promise<Array<SearchResult>> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const encodedSearchTerm: string = encodeURIComponent(searchTerm);
    let url: string =
        API_BASE_URL + "/" + typeName + "?" + QUERY_PARAMETER_SEARCH + "=" + encodedSearchTerm;
    if (attributeName) {
        const encodedAttributeName: string = encodeURIComponent(attributeName);
        url = url + "&" + QUERY_PARAMETER_ATTRIBUTE + "=" + encodedAttributeName;
    }
    const response: Response = await fetch(url, {
        headers: authorizationHeaders,
    });
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const result: Array<SearchResult> = await response.json();
    return result;
}

export async function updateObject(
    typeName: string,
    identifier: string,
    objectData: DaxterObject,
    etag: string
): Promise<ObjectPayload> {
    const authorizationHeaders: Record<string, string> = await buildAuthorizationHeaders();
    const url: string = API_BASE_URL + "/" + typeName + "/" + identifier;
    const response: Response = await fetch(url, {
        body: JSON.stringify(objectData),
        headers: {
            ...authorizationHeaders,
            [CONTENT_TYPE_HEADER]: CONTENT_TYPE_JSON,
            [HEADER_IF_MATCH]: etag,
        },
        method: HTTP_METHOD_PUT,
    });
    if (response.status === STATUS_CODE_PRECONDITION_FAILED) {
        const preconditionError: Error = new Error("PRECONDITION_FAILED");
        throw preconditionError;
    }
    if (!response.ok) {
        const errorBody: { error: string } = await response.json();
        throw new Error(errorBody.error);
    }
    const object: DaxterObject = await response.json();
    const newEtag: string = response.headers.get(HEADER_ETAG) ?? "";
    const result: ObjectPayload = { etag: newEtag, object: object };
    return result;
}
