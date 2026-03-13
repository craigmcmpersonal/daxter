require("isomorphic-fetch");

const { Client } = require("@microsoft/microsoft-graph-client");

const {
    GRAPH_API_GROUPS_PATH,
    GRAPH_CONSISTENCY_LEVEL_EVENTUAL,
    GRAPH_HEADER_CONSISTENCY_LEVEL,
    GROUP_MAIL_ENABLED,
    GROUP_MAIL_NICKNAME_PREFIX,
    GROUP_SECURITY_ENABLED,
} = require("./constants.js");
const { log } = require("./utilities.js");

/**
 * Creates an authenticated Microsoft Graph client.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @returns {Client} The configured Graph client.
 */
const createGraphClient = (accessToken) => {
    const authenticationProvider = (done) => {
        done(null, accessToken);
    };
    const result = Client.init({
        authProvider: authenticationProvider,
    });
    return result;
};

/**
 * Creates a security group with the given properties.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {object} properties - Group attributes (e.g., displayName, description).
 * @returns {Promise<object>} The created group object including id.
 */
const createGroup = async (accessToken, properties) => {
    const graphClient = createGraphClient(accessToken);
    const timestamp = Date.now().toString();
    const mailNickname = GROUP_MAIL_NICKNAME_PREFIX + timestamp;
    const groupPayload = {
        ...properties,
        mailEnabled: GROUP_MAIL_ENABLED,
        mailNickname: mailNickname,
        securityEnabled: GROUP_SECURITY_ENABLED,
    };
    const request = graphClient.api(GRAPH_API_GROUPS_PATH);
    const result = await request.post(groupPayload);
    log("Created group.", { groupIdentifier: result.id });
    return result;
};

/**
 * Deletes a group by identifier.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} identifier - The group object identifier.
 * @returns {Promise<void>}
 */
const deleteGroup = async (accessToken, identifier) => {
    const graphClient = createGraphClient(accessToken);
    const groupPath = GRAPH_API_GROUPS_PATH + "/" + identifier;
    const request = graphClient.api(groupPath);
    await request.delete();
    log("Deleted group.", { groupIdentifier: identifier });
};

/**
 * Retrieves specified attributes of a group by identifier.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} identifier - The group object identifier.
 * @param {Array<string>} attributeNames - The attribute names to retrieve.
 * @returns {Promise<object>} The group attributes as a key-value map.
 */
const retrieveGroup = async (accessToken, identifier, attributeNames) => {
    const graphClient = createGraphClient(accessToken);
    const groupPath = GRAPH_API_GROUPS_PATH + "/" + identifier;
    const request = graphClient.api(groupPath);
    const requestWithSelect = request.select(attributeNames);
    const result = await requestWithSelect.get();
    return result;
};

/**
 * Searches for groups using an OData filter expression.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} filterExpression - The OData $filter expression.
 * @param {Array<string>} attributeNames - The attribute names to retrieve.
 * @returns {Promise<Array<object>>} Array of matching group attribute maps.
 */
const searchGroups = async (accessToken, filterExpression, attributeNames) => {
    const graphClient = createGraphClient(accessToken);
    const request = graphClient.api(GRAPH_API_GROUPS_PATH);
    const requestWithHeader = request.header(
        GRAPH_HEADER_CONSISTENCY_LEVEL,
        GRAPH_CONSISTENCY_LEVEL_EVENTUAL
    );
    const requestWithFilter = requestWithHeader.filter(filterExpression);
    const requestWithSelect = requestWithFilter.select(attributeNames);
    const requestWithCount = requestWithSelect.count(true);
    const response = await requestWithCount.get();
    const result = response.value;
    return result;
};

/**
 * Updates a group's attributes by identifier.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} identifier - The group object identifier.
 * @param {object} properties - The attributes to update.
 * @returns {Promise<void>}
 */
const updateGroup = async (accessToken, identifier, properties) => {
    const graphClient = createGraphClient(accessToken);
    const groupPath = GRAPH_API_GROUPS_PATH + "/" + identifier;
    const request = graphClient.api(groupPath);
    await request.patch(properties);
    log("Updated group.", { groupIdentifier: identifier });
};

module.exports = {
    createGroup,
    deleteGroup,
    retrieveGroup,
    searchGroups,
    updateGroup,
};
