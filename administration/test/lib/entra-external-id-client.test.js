const path = require("node:path");

const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const { after, before, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { ConfidentialClientApplication } = require(
    path.resolve(__dirname, "../../server/node_modules/@azure/msal-node")
);

const {
    createGroup,
    deleteGroup,
    retrieveGroup,
    searchGroups,
    updateGroup,
} = require("../../server/lib/entra-external-id-client.js");
const {
    ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER,
    ENVIRONMENT_VARIABLE_CLIENT_SECRET,
    ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER,
    GRAPH_SCOPE_DEFAULT,
    MICROSOFT_AUTHORITY_BASE_URL,
} = require("../../server/lib/constants.js");

const EXTENSION_ATTRIBUTE_ACTIVE = "extension_a3621bdf60864e98ace44f698ffe3ca9_active";
const TEST_GROUP_DESCRIPTION = "Integration test group for entra-external-id-client";
const TEST_GROUP_DISPLAY_NAME = "Daxter Test Group";
const TEST_GROUP_UPDATED_DESCRIPTION = "Updated description for integration test";

/** @type {string} */
let accessToken = null;

/** @type {Array<string>} */
const createdGroupIdentifiers = [];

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
 * Deletes a group, suppressing errors if it does not exist.
 * @param {string} identifier - The group identifier to delete.
 * @returns {Promise<void>}
 */
const deleteGroupQuietly = async (identifier) => {
    try {
        await deleteGroup(accessToken, identifier);
    } catch (error) {
        // Group may already be deleted; ignore cleanup errors.
    }
};

describe("entra-external-id-client", () => {

    before(async () => {
        accessToken = await acquireAccessToken();
    });

    after(async () => {
        for (const item of createdGroupIdentifiers) {
            await deleteGroupQuietly(item);
        }
    });

    describe("createGroup", () => {
        it("should create a security group and return it with an id", async () => {
            const properties = {
                displayName: TEST_GROUP_DISPLAY_NAME,
                description: TEST_GROUP_DESCRIPTION,
            };
            const result = await createGroup(accessToken, properties);

            assert.ok(result.id);
            assert.equal(result.displayName, TEST_GROUP_DISPLAY_NAME);
            assert.equal(result.description, TEST_GROUP_DESCRIPTION);

            createdGroupIdentifiers.push(result.id);
        });
    });

    describe("retrieveGroup", () => {
        it("should retrieve specified attributes of a created group", async () => {
            const properties = {
                displayName: TEST_GROUP_DISPLAY_NAME + " Retrieve",
                description: TEST_GROUP_DESCRIPTION,
            };
            const createdGroup = await createGroup(accessToken, properties);
            createdGroupIdentifiers.push(createdGroup.id);

            const attributeNames = ["id", "displayName", "description"];
            const result = await retrieveGroup(
                accessToken, createdGroup.id, attributeNames
            );

            assert.equal(result.displayName, properties.displayName);
            assert.equal(result.description, TEST_GROUP_DESCRIPTION);
        });
    });

    describe("updateGroup", () => {
        it("should update group attributes and verify the changes", async () => {
            const properties = {
                displayName: TEST_GROUP_DISPLAY_NAME + " Update",
                description: TEST_GROUP_DESCRIPTION,
            };
            const createdGroup = await createGroup(accessToken, properties);
            createdGroupIdentifiers.push(createdGroup.id);

            const updatedProperties = {
                description: TEST_GROUP_UPDATED_DESCRIPTION,
            };
            await updateGroup(accessToken, createdGroup.id, updatedProperties);

            const attributeNames = ["id", "displayName", "description"];
            const result = await retrieveGroup(
                accessToken, createdGroup.id, attributeNames
            );

            assert.equal(result.description, TEST_GROUP_UPDATED_DESCRIPTION);
        });
    });

    describe("searchGroups", () => {
        it("should find a group by displayName filter", async () => {
            const uniqueSuffix = Date.now().toString();
            const uniqueName = "DaxterSearch " + uniqueSuffix;
            const properties = {
                displayName: uniqueName,
                description: TEST_GROUP_DESCRIPTION,
            };
            const createdGroup = await createGroup(accessToken, properties);
            createdGroupIdentifiers.push(createdGroup.id);

            const filterExpression = "displayName eq '" + uniqueName + "'";
            const attributeNames = ["id", "displayName"];
            const result = await searchGroups(
                accessToken, filterExpression, attributeNames
            );

            const matchingGroup = result.find(
                (item) => item.id === createdGroup.id
            );
            assert.ok(matchingGroup);
            assert.equal(matchingGroup.displayName, uniqueName);
        });
    });

    describe("extension attributes", () => {
        it("should handle extension attributes on create and retrieve", async () => {
            const properties = {
                displayName: TEST_GROUP_DISPLAY_NAME + " Extension",
                description: TEST_GROUP_DESCRIPTION,
                [EXTENSION_ATTRIBUTE_ACTIVE]: true,
            };
            const createdGroup = await createGroup(accessToken, properties);
            createdGroupIdentifiers.push(createdGroup.id);

            const attributeNames = ["id", "displayName", EXTENSION_ATTRIBUTE_ACTIVE];
            const result = await retrieveGroup(
                accessToken, createdGroup.id, attributeNames
            );

            assert.equal(result[EXTENSION_ATTRIBUTE_ACTIVE], true);
        });
    });

    describe("deleteGroup", () => {
        it("should delete a group so it can no longer be retrieved", async () => {
            const properties = {
                displayName: TEST_GROUP_DISPLAY_NAME + " Delete",
                description: TEST_GROUP_DESCRIPTION,
            };
            const createdGroup = await createGroup(accessToken, properties);

            await deleteGroup(accessToken, createdGroup.id);

            await assert.rejects(
                async () => {
                    const attributeNames = ["id"];
                    await retrieveGroup(accessToken, createdGroup.id, attributeNames);
                }
            );
        });
    });
});
