const path = require("node:path");

const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const { after, before, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { ConfidentialClientApplication } = require(
    path.resolve(__dirname, "../../server/node_modules/@azure/msal-node")
);

const {
    createObject,
    deleteObject,
    retrieveObject,
    searchObjects,
    updateObject,
} = require("../../server/lib/object-service.js");
const {
    deleteGroup,
} = require("../../server/lib/entra-external-id-client.js");
const {
    deleteBlob,
} = require("../../server/lib/storage-client.js");
const {
    ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER,
    ENVIRONMENT_VARIABLE_CLIENT_SECRET,
    ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER,
    GRAPH_SCOPE_DEFAULT,
    MICROSOFT_AUTHORITY_BASE_URL,
    STATUS_CODE_PRECONDITION_FAILED,
} = require("../../server/lib/constants.js");

const CONTAINER_NAME_ORGANIZATION = "organization";
const STALE_ETAG = "\"0x0000000000000001\"";
const TEST_ORGANIZATION_DESCRIPTION = "Integration test organization for object-service";
const TEST_ORGANIZATION_DOMAINS = ["test-object-service.example.com"];
const TEST_ORGANIZATION_NAME = "Daxter Object Service Test";
const TEST_TYPE_NAME = "organization";
const UPDATED_ORGANIZATION_DESCRIPTION = "Updated description for object-service test";

/** @type {string} */
let accessToken = null;

/** @type {Array<{identifier: string, typeName: string}>} */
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
 * Deletes a group quietly, suppressing errors.
 * @param {string} identifier - The group identifier.
 * @returns {Promise<void>}
 */
const deleteGroupQuietly = async (identifier) => {
    try {
        await deleteGroup(accessToken, identifier);
    } catch (error) {
        // Group may already be deleted; ignore cleanup errors.
    }
};

/**
 * Deletes a blob quietly, suppressing errors.
 * @param {string} containerName - The container name.
 * @param {string} blobName - The blob name.
 * @returns {Promise<void>}
 */
const deleteBlobQuietly = async (containerName, blobName) => {
    try {
        await deleteBlob(containerName, blobName);
    } catch (error) {
        // Blob may already be deleted; ignore cleanup errors.
    }
};

/**
 * Cleans up a created object by deleting its Entra group and storage blob.
 * @param {string} typeName - The Daxter type name.
 * @param {string} identifier - The object identifier.
 * @returns {Promise<void>}
 */
const cleanUpObject = async (typeName, identifier) => {
    await deleteBlobQuietly(typeName, identifier);
    await deleteGroupQuietly(identifier);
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

describe("object-service", () => {

    before(async () => {
        accessToken = await acquireAccessToken();
    });

    after(async () => {
        for (const item of createdObjects) {
            await cleanUpObject(item.typeName, item.identifier);
        }
    });

    describe("createObject", () => {
        it("should create an organization and return it with an etag", async () => {
            const uniqueSuffix = Date.now().toString();
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);

            assert.ok(createResult.object);
            assert.ok(createResult.etag);
            assert.ok(createResult.object.identifier);
            assert.equal(createResult.object.name, objectData.name);
            assert.equal(createResult.object.description, objectData.description);
            assert.equal(createResult.object.active, true);
            assert.deepEqual(createResult.object.domains, TEST_ORGANIZATION_DOMAINS);

            createdObjects.push({
                identifier: createResult.object.identifier,
                typeName: TEST_TYPE_NAME,
            });
        });

        it("should store Entra-mapped properties in Entra and not in the blob", async () => {
            const uniqueSuffix = Date.now().toString() + "-split";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            objectData.applications = ["app-001"];
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const { downloadBlob } = require("../../server/lib/storage-client.js");
            const blobResult = await downloadBlob(CONTAINER_NAME_ORGANIZATION, objectIdentifier);
            const blobContent = blobResult.content;

            assert.equal(blobContent.name, undefined);
            assert.equal(blobContent.description, undefined);
            assert.equal(blobContent.active, undefined);
            assert.equal(blobContent.identifier, undefined);
            assert.deepEqual(blobContent.domains, TEST_ORGANIZATION_DOMAINS);
            assert.deepEqual(blobContent.applications, ["app-001"]);
        });
    });

    describe("retrieveObject", () => {
        it("should retrieve an organization and merge Entra and blob data", async () => {
            const uniqueSuffix = Date.now().toString() + "-retrieve";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            objectData.multifactorAuthenticationRequired = false;
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const retrieveResult = await retrieveObject(accessToken, TEST_TYPE_NAME, objectIdentifier);

            assert.equal(retrieveResult.object.identifier, objectIdentifier);
            assert.equal(retrieveResult.object.name, objectData.name);
            assert.equal(retrieveResult.object.description, objectData.description);
            assert.equal(retrieveResult.object.active, true);
            assert.deepEqual(retrieveResult.object.domains, TEST_ORGANIZATION_DOMAINS);
            assert.equal(retrieveResult.object.multifactorAuthenticationRequired, false);
            assert.ok(retrieveResult.etag);
        });
    });

    describe("updateObject", () => {
        it("should update an organization with a valid etag", async () => {
            const uniqueSuffix = Date.now().toString() + "-update";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;
            const originalEtag = createResult.etag;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const updatedData = {
                name: objectData.name,
                description: UPDATED_ORGANIZATION_DESCRIPTION,
                active: true,
                domains: ["updated.example.com"],
            };
            const updateResult = await updateObject(
                accessToken, TEST_TYPE_NAME, objectIdentifier, updatedData, originalEtag
            );

            assert.equal(updateResult.object.description, UPDATED_ORGANIZATION_DESCRIPTION);
            assert.deepEqual(updateResult.object.domains, ["updated.example.com"]);
            assert.ok(updateResult.etag);
            assert.notEqual(updateResult.etag, originalEtag);
        });

        it("should reject an update with a stale etag", async () => {
            const uniqueSuffix = Date.now().toString() + "-stale";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const updatedData = {
                name: objectData.name,
                description: UPDATED_ORGANIZATION_DESCRIPTION,
                active: true,
                domains: TEST_ORGANIZATION_DOMAINS,
            };

            await assert.rejects(
                async () => {
                    await updateObject(
                        accessToken, TEST_TYPE_NAME, objectIdentifier, updatedData, STALE_ETAG
                    );
                },
                (error) => {
                    const hasCorrectStatusCode = error.statusCode === STATUS_CODE_PRECONDITION_FAILED;
                    return hasCorrectStatusCode;
                }
            );
        });
    });

    describe("deleteObject", () => {
        it("should delete an existing object from both Entra and Azure Storage", async () => {
            const uniqueSuffix = Date.now().toString() + "-delete";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            await deleteObject(accessToken, TEST_TYPE_NAME, objectIdentifier);

            await assert.rejects(
                async () => {
                    await retrieveObject(accessToken, TEST_TYPE_NAME, objectIdentifier);
                }
            );
        });

        it("should throw when deleting a nonexistent object", async () => {
            const nonexistentIdentifier = "00000000-0000-0000-0000-000000000000";

            await assert.rejects(
                async () => {
                    await deleteObject(accessToken, TEST_TYPE_NAME, nonexistentIdentifier);
                }
            );
        });
    });

    describe("searchObjects", () => {
        it("should find an organization by name and return only searchable fields", async () => {
            const uniqueSuffix = Date.now().toString() + "-search";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const searchResults = await searchObjects(
                accessToken, TEST_TYPE_NAME, TEST_ORGANIZATION_NAME + " " + uniqueSuffix
            );

            const matchingResult = searchResults.find(
                (item) => item.identifier === objectIdentifier
            );
            assert.ok(matchingResult);
            assert.equal(matchingResult.name, objectData.name);
            assert.equal(matchingResult.active, true);
            assert.equal(matchingResult.description, undefined);
            assert.equal(matchingResult.domains, undefined);
        });

        it("should search by a specific string attribute with substring post-filtering", async () => {
            const uniqueSuffix = Date.now().toString() + "-attrstr";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const searchResults = await searchObjects(
                accessToken, TEST_TYPE_NAME, objectData.name, "name"
            );

            const matchingResult = searchResults.find(
                (item) => item.identifier === objectIdentifier
            );
            assert.ok(matchingResult);
            assert.equal(matchingResult.name, objectData.name);
        });

        it("should search by a boolean attribute", async () => {
            const uniqueSuffix = Date.now().toString() + "-attrbool";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const searchResults = await searchObjects(
                accessToken, TEST_TYPE_NAME, "true", "active"
            );

            const matchingResult = searchResults.find(
                (item) => item.identifier === objectIdentifier
            );
            assert.ok(matchingResult);
            assert.equal(matchingResult.active, true);
        });

        it("should search by identifier using direct retrieval", async () => {
            const uniqueSuffix = Date.now().toString() + "-attrid";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const searchResults = await searchObjects(
                accessToken, TEST_TYPE_NAME, objectIdentifier, "identifier"
            );

            assert.equal(searchResults.length, 1);
            assert.equal(searchResults[0].identifier, objectIdentifier);
            assert.equal(searchResults[0].name, objectData.name);
        });

        it("should preserve multi-attribute search when attributeName is omitted", async () => {
            const uniqueSuffix = Date.now().toString() + "-noattr";
            const objectData = buildTestOrganizationData(uniqueSuffix);
            const createResult = await createObject(accessToken, TEST_TYPE_NAME, objectData);
            const objectIdentifier = createResult.object.identifier;

            createdObjects.push({
                identifier: objectIdentifier,
                typeName: TEST_TYPE_NAME,
            });

            const searchResults = await searchObjects(
                accessToken, TEST_TYPE_NAME, objectData.name
            );

            const matchingResult = searchResults.find(
                (item) => item.identifier === objectIdentifier
            );
            assert.ok(matchingResult);
            assert.equal(matchingResult.name, objectData.name);
        });
    });
});
