const http = require("node:http");
const path = require("node:path");

const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const { after, before, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { ConfidentialClientApplication } = require(
    path.resolve(__dirname, "../../server/node_modules/@azure/msal-node")
);

const {
    ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER,
    ENVIRONMENT_VARIABLE_CLIENT_SECRET,
    ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER,
    GRAPH_SCOPE_DEFAULT,
    MICROSOFT_AUTHORITY_BASE_URL,
    STATUS_CODE_BAD_REQUEST,
    STATUS_CODE_CREATED,
    STATUS_CODE_NOT_FOUND,
    STATUS_CODE_OK,
    STATUS_CODE_PRECONDITION_FAILED,
} = require("../../server/lib/constants.js");
const {
    deleteGroup,
} = require("../../server/lib/entra-external-id-client.js");
const {
    deleteBlob,
} = require("../../server/lib/storage-client.js");

const CONTAINER_NAME_ORGANIZATION = "organization";
const CONTENT_TYPE_HEADER_NAME = "Content-Type";
const CONTENT_TYPE_JSON = "application/json";
const ETAG_HEADER_NAME = "etag";
const HEADER_IF_MATCH_NAME = "If-Match";
const PATH_ORGANIZATION = "/api/organization";
const STALE_ETAG = "\"0x0000000000000001\"";
const TEST_ORGANIZATION_DESCRIPTION = "Integration test organization for route tests";
const TEST_ORGANIZATION_DOMAINS = ["route-test.example.com"];
const TEST_ORGANIZATION_NAME = "Daxter Route Test";
const TEST_PORT = 0;
const UPDATED_DESCRIPTION = "Updated description via route test";

/** @type {string} */
let accessToken = null;

/** @type {http.Server} */
let server = null;

/** @type {string} */
let baseUrl = null;

/** @type {Array<{identifier: string}>} */
const createdObjects = [];

/**
 * Acquires an access token for Microsoft Graph using client credentials flow.
 * @returns {Promise<string>} The access token.
 */
const acquireAccessToken = async () => {
    const tenantIdentifier = process.env[ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER];
    const clientIdentifier = process.env[ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER];
    const clientSecret = process.env[ENVIRONMENT_VARIABLE_CLIENT_SECRET];
    const authority = MICROSOFT_AUTHORITY_BASE_URL + tenantIdentifier;
    const configuration = {
        auth: {
            clientId: clientIdentifier,
            authority: authority,
            clientSecret: clientSecret,
        },
    };
    const application = new ConfidentialClientApplication(configuration);
    const tokenRequest = {
        scopes: [GRAPH_SCOPE_DEFAULT],
    };
    const tokenResponse = await application.acquireTokenByClientCredential(tokenRequest);
    const result = tokenResponse.accessToken;
    return result;
};

/**
 * Makes an HTTP request to the test server and returns the parsed response.
 * @param {string} method - The HTTP method.
 * @param {string} urlPath - The URL path.
 * @param {object|null} [body] - Optional request body.
 * @param {object|null} [extraHeaders] - Optional additional headers.
 * @returns {Promise<{statusCode: number, body: object, headers: object}>}
 */
const makeRequest = (method, urlPath, body, extraHeaders) => {
    const fullUrl = baseUrl + urlPath;
    const requestHeaders = {
        "Authorization": "Bearer " + accessToken,
        ...extraHeaders,
    };
    if (body) {
        requestHeaders[CONTENT_TYPE_HEADER_NAME] = CONTENT_TYPE_JSON;
    }
    const result = new Promise((resolve, reject) => {
        const request = http.request(fullUrl, { method: method, headers: requestHeaders }, (response) => {
            const chunks = [];
            response.on("data", (chunk) => {
                chunks.push(chunk);
            });
            response.on("end", () => {
                const bodyText = Buffer.concat(chunks).toString("utf8");
                const parsedBody = bodyText ? JSON.parse(bodyText) : {};
                resolve({ statusCode: response.statusCode, body: parsedBody, headers: response.headers });
            });
        });
        request.on("error", reject);
        if (body) {
            const serializedBody = JSON.stringify(body);
            request.write(serializedBody);
        }
        request.end();
    });
    return result;
};

/**
 * Builds test organization data with a unique name suffix.
 * @param {string} suffix - A suffix to make the name unique.
 * @returns {object} The test organization data.
 */
const buildTestOrganizationData = (suffix) => {
    const result = {
        name: TEST_ORGANIZATION_NAME + " " + suffix,
        description: TEST_ORGANIZATION_DESCRIPTION,
        active: true,
        domains: TEST_ORGANIZATION_DOMAINS,
    };
    return result;
};

/**
 * Cleans up a created object by deleting its storage blob and Entra group.
 * @param {string} identifier - The object identifier.
 * @returns {Promise<void>}
 */
const cleanUpObject = async (identifier) => {
    try {
        await deleteBlob(CONTAINER_NAME_ORGANIZATION, identifier);
    } catch (error) {
        // Blob may already be deleted.
    }
    try {
        await deleteGroup(accessToken, identifier);
    } catch (error) {
        // Group may already be deleted.
    }
};

describe("object-routes", () => {

    before(async () => {
        accessToken = await acquireAccessToken();
        const application = require("../../server/index.js");
        server = application.listen(TEST_PORT);
        const address = server.address();
        baseUrl = "http://127.0.0.1:" + address.port;
    });

    after(async () => {
        for (const item of createdObjects) {
            await cleanUpObject(item.identifier);
        }
        if (server) {
            server.close();
        }
    });

    describe("POST /api/organization", () => {
        it("should create an organization and return it with an ETag", async () => {
            const uniqueSuffix = Date.now().toString() + "-post";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const response = await makeRequest("POST", PATH_ORGANIZATION, objectData);

            assert.equal(response.statusCode, STATUS_CODE_CREATED);
            assert.ok(response.body.identifier);
            assert.equal(response.body.name, objectData.name);
            assert.equal(response.body.description, objectData.description);
            assert.deepEqual(response.body.domains, TEST_ORGANIZATION_DOMAINS);
            assert.ok(response.headers[ETAG_HEADER_NAME]);

            createdObjects.push({ identifier: response.body.identifier });
        });
    });

    describe("GET /api/organization/:identifier", () => {
        it("should retrieve a created organization", async () => {
            const uniqueSuffix = Date.now().toString() + "-get";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResponse = await makeRequest("POST", PATH_ORGANIZATION, objectData);
            const objectIdentifier = createResponse.body.identifier;
            createdObjects.push({ identifier: objectIdentifier });

            const retrievePath = PATH_ORGANIZATION + "/" + objectIdentifier;
            const response = await makeRequest("GET", retrievePath);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.equal(response.body.identifier, objectIdentifier);
            assert.equal(response.body.name, objectData.name);
            assert.equal(response.body.description, objectData.description);
            assert.ok(response.headers[ETAG_HEADER_NAME]);
        });
    });

    describe("PUT /api/organization/:identifier", () => {
        it("should update an organization with a valid ETag", async () => {
            const uniqueSuffix = Date.now().toString() + "-put";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResponse = await makeRequest("POST", PATH_ORGANIZATION, objectData);
            const objectIdentifier = createResponse.body.identifier;
            const originalEtag = createResponse.headers[ETAG_HEADER_NAME];
            createdObjects.push({ identifier: objectIdentifier });

            const updatedData = {
                name: objectData.name,
                description: UPDATED_DESCRIPTION,
                active: true,
                domains: ["updated-route.example.com"],
            };
            const updatePath = PATH_ORGANIZATION + "/" + objectIdentifier;
            const updateHeaders = {};
            updateHeaders[HEADER_IF_MATCH_NAME] = originalEtag;
            const response = await makeRequest("PUT", updatePath, updatedData, updateHeaders);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.equal(response.body.description, UPDATED_DESCRIPTION);
            assert.deepEqual(response.body.domains, ["updated-route.example.com"]);
            assert.ok(response.headers[ETAG_HEADER_NAME]);
            assert.notEqual(response.headers[ETAG_HEADER_NAME], originalEtag);
        });

        it("should return 412 when the ETag is stale", async () => {
            const uniqueSuffix = Date.now().toString() + "-stale";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResponse = await makeRequest("POST", PATH_ORGANIZATION, objectData);
            const objectIdentifier = createResponse.body.identifier;
            createdObjects.push({ identifier: objectIdentifier });

            const updatedData = {
                name: objectData.name,
                description: UPDATED_DESCRIPTION,
                active: true,
                domains: TEST_ORGANIZATION_DOMAINS,
            };
            const updatePath = PATH_ORGANIZATION + "/" + objectIdentifier;
            const updateHeaders = {};
            updateHeaders[HEADER_IF_MATCH_NAME] = STALE_ETAG;
            const response = await makeRequest("PUT", updatePath, updatedData, updateHeaders);

            assert.equal(response.statusCode, STATUS_CODE_PRECONDITION_FAILED);
            assert.ok(response.body.error);
        });

        it("should return 400 when If-Match header is missing", async () => {
            const uniqueSuffix = Date.now().toString() + "-nomatch";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResponse = await makeRequest("POST", PATH_ORGANIZATION, objectData);
            const objectIdentifier = createResponse.body.identifier;
            createdObjects.push({ identifier: objectIdentifier });

            const updatePath = PATH_ORGANIZATION + "/" + objectIdentifier;
            const response = await makeRequest("PUT", updatePath, objectData);

            assert.equal(response.statusCode, STATUS_CODE_BAD_REQUEST);
            assert.ok(response.body.error);
        });
    });

    describe("DELETE /api/organization/:identifier", () => {
        it("should delete an organization and return 200", async () => {
            const uniqueSuffix = Date.now().toString() + "-delete";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResponse = await makeRequest("POST", PATH_ORGANIZATION, objectData);
            const objectIdentifier = createResponse.body.identifier;

            const deletePath = PATH_ORGANIZATION + "/" + objectIdentifier;
            const response = await makeRequest("DELETE", deletePath);

            assert.equal(response.statusCode, STATUS_CODE_OK);
        });

        it("should return 404 for an unknown type", async () => {
            const deletePath = "/api/nonexistenttype/some-identifier";
            const response = await makeRequest("DELETE", deletePath);

            assert.equal(response.statusCode, STATUS_CODE_NOT_FOUND);
            assert.ok(response.body.error);
        });

        it("should return an error for a nonexistent object", async () => {
            const nonexistentIdentifier = "00000000-0000-0000-0000-000000000000";
            const deletePath = PATH_ORGANIZATION + "/" + nonexistentIdentifier;
            const response = await makeRequest("DELETE", deletePath);

            const isErrorResponse = response.statusCode >= 400;
            assert.ok(isErrorResponse);
            assert.ok(response.body.error);
        });
    });

    describe("GET /api/organization?search=", () => {
        it("should return matching results for a search term", async () => {
            const uniqueSuffix = Date.now().toString() + "-search";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResponse = await makeRequest("POST", PATH_ORGANIZATION, objectData);
            const objectIdentifier = createResponse.body.identifier;
            createdObjects.push({ identifier: objectIdentifier });

            const searchPath = PATH_ORGANIZATION + "?search=" + encodeURIComponent(objectData.name);
            const response = await makeRequest("GET", searchPath);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.ok(Array.isArray(response.body));
            const matchingResult = response.body.find(
                (item) => item.identifier === objectIdentifier
            );
            assert.ok(matchingResult);
            assert.equal(matchingResult.name, objectData.name);
        });

        it("should forward the attribute query parameter for attribute-specific search", async () => {
            const uniqueSuffix = Date.now().toString() + "-attrsearch";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResponse = await makeRequest("POST", PATH_ORGANIZATION, objectData);
            const objectIdentifier = createResponse.body.identifier;
            createdObjects.push({ identifier: objectIdentifier });

            const searchPath = PATH_ORGANIZATION + "?search=" + encodeURIComponent(objectData.name) + "&attribute=name";
            const response = await makeRequest("GET", searchPath);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.ok(Array.isArray(response.body));
            const matchingResult = response.body.find(
                (item) => item.identifier === objectIdentifier
            );
            assert.ok(matchingResult);
            assert.equal(matchingResult.name, objectData.name);
        });

        it("should return 400 when search term is missing", async () => {
            const response = await makeRequest("GET", PATH_ORGANIZATION);

            assert.equal(response.statusCode, STATUS_CODE_BAD_REQUEST);
            assert.ok(response.body.error);
        });
    });
});
