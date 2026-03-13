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
    STATUS_CODE_NOT_FOUND,
    STATUS_CODE_OK,
    STATUS_CODE_UNAUTHORIZED,
} = require("../../server/lib/constants.js");

const EXPECTED_TYPE_NAME = "organization";
const EXPECTED_TYPE_TITLE = "Organization";
const PATH_FORM_SCHEMA = "/api/types/organization/form-schema";
const PATH_NONEXISTENT_FORM_SCHEMA = "/api/types/nonexistent/form-schema";
const PATH_NONEXISTENT_SEARCHABLE_PROPERTIES = "/api/types/nonexistent/searchable-properties";
const PATH_NONEXISTENT_UI_SCHEMA = "/api/types/nonexistent/ui-schema";
const PATH_SEARCHABLE_PROPERTIES = "/api/types/organization/searchable-properties";
const PATH_TYPES = "/api/types";
const PATH_UI_SCHEMA = "/api/types/organization/ui-schema";
const TEST_PORT = 0;

/** @type {string} */
let accessToken = null;

/** @type {http.Server} */
let server = null;

/** @type {string} */
let baseUrl = null;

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
 * Makes an HTTP GET request to the test server.
 * @param {string} urlPath - The URL path.
 * @param {boolean} [includeAuthorization] - Whether to include the Authorization header.
 * @returns {Promise<{statusCode: number, body: object}>} The response.
 */
const makeGetRequest = (urlPath, includeAuthorization) => {
    const fullUrl = baseUrl + urlPath;
    const requestHeaders = {};
    if (includeAuthorization) {
        requestHeaders["Authorization"] = "Bearer " + accessToken;
    }
    const result = new Promise((resolve, reject) => {
        const request = http.request(fullUrl, { method: "GET", headers: requestHeaders }, (response) => {
            const chunks = [];
            response.on("data", (chunk) => {
                chunks.push(chunk);
            });
            response.on("end", () => {
                const bodyText = Buffer.concat(chunks).toString("utf8");
                const body = bodyText ? JSON.parse(bodyText) : {};
                resolve({ statusCode: response.statusCode, body: body });
            });
        });
        request.on("error", reject);
        request.end();
    });
    return result;
};

describe("types-routes", () => {

    before(async () => {
        accessToken = await acquireAccessToken();
        const application = require("../../server/index.js");
        server = application.listen(TEST_PORT);
        const address = server.address();
        baseUrl = "http://127.0.0.1:" + address.port;
    });

    after(() => {
        if (server) {
            server.close();
        }
    });

    describe("GET /api/types", () => {
        it("should return the list of available types", async () => {
            const response = await makeGetRequest(PATH_TYPES, true);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.ok(Array.isArray(response.body));
            const organizationType = response.body.find(
                (item) => item.name === EXPECTED_TYPE_NAME
            );
            assert.ok(organizationType);
            assert.equal(organizationType.title, EXPECTED_TYPE_TITLE);
        });

        it("should return 401 when no authorization token is provided", async () => {
            const response = await makeGetRequest(PATH_TYPES, false);

            assert.equal(response.statusCode, STATUS_CODE_UNAUTHORIZED);
            assert.ok(response.body.error);
        });
    });

    describe("GET /api/types/:typeName/form-schema", () => {
        it("should return the form schema for a valid type", async () => {
            const response = await makeGetRequest(PATH_FORM_SCHEMA, true);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.ok(response.body.properties);
            assert.equal(response.body.title, EXPECTED_TYPE_TITLE);
        });

        it("should return 404 for a nonexistent type", async () => {
            const response = await makeGetRequest(PATH_NONEXISTENT_FORM_SCHEMA, true);

            assert.equal(response.statusCode, STATUS_CODE_NOT_FOUND);
            assert.ok(response.body.error);
        });
    });

    describe("GET /api/types/:typeName/searchable-properties", () => {
        it("should return searchable property descriptors for a valid type", async () => {
            const response = await makeGetRequest(PATH_SEARCHABLE_PROPERTIES, true);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.ok(Array.isArray(response.body));
            assert.equal(response.body.length, 3);

            const identifierDescriptor = response.body.find(
                (item) => item.name === "identifier"
            );
            assert.ok(identifierDescriptor);
            assert.equal(identifierDescriptor.type, "string");
            assert.equal(identifierDescriptor.title, "Unique identifier for the organization.");

            const nameDescriptor = response.body.find(
                (item) => item.name === "name"
            );
            assert.ok(nameDescriptor);
            assert.equal(nameDescriptor.type, "string");
            assert.equal(nameDescriptor.title, "Display name of the organization.");

            const activeDescriptor = response.body.find(
                (item) => item.name === "active"
            );
            assert.ok(activeDescriptor);
            assert.equal(activeDescriptor.type, "boolean");
            assert.equal(activeDescriptor.title, "Whether the organization is currently active.");
        });

        it("should return 404 for a nonexistent type", async () => {
            const response = await makeGetRequest(PATH_NONEXISTENT_SEARCHABLE_PROPERTIES, true);

            assert.equal(response.statusCode, STATUS_CODE_NOT_FOUND);
            assert.ok(response.body.error);
        });
    });

    describe("GET /api/types/:typeName/ui-schema", () => {
        it("should return the UI schema for a valid type", async () => {
            const response = await makeGetRequest(PATH_UI_SCHEMA, true);

            assert.equal(response.statusCode, STATUS_CODE_OK);
            assert.ok(response.body);
        });

        it("should return 404 for a nonexistent type", async () => {
            const response = await makeGetRequest(PATH_NONEXISTENT_UI_SCHEMA, true);

            assert.equal(response.statusCode, STATUS_CODE_NOT_FOUND);
            assert.ok(response.body.error);
        });
    });
});
