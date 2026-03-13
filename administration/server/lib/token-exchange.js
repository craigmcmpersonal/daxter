const { ConfidentialClientApplication } = require("@azure/msal-node");

const {
    ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER,
    ENVIRONMENT_VARIABLE_CLIENT_SECRET,
    ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER,
    GRAPH_SCOPE_DEFAULT,
    MICROSOFT_AUTHORITY_BASE_URL,
} = require("./constants.js");
const ON_BEHALF_OF_GRANT_TYPE = "urn:ietf:params:oauth:grant-type:jwt-bearer";

/** @type {ConfidentialClientApplication|null} */
let confidentialClient = null;

/**
 * Initializes the MSAL ConfidentialClientApplication on first use.
 */
const ensureClientInitialized = () => {
    if (confidentialClient) {
        return;
    }
    const tenantIdentifier = process.env[ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER];
    const clientIdentifier = process.env[ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER];
    const clientSecret = process.env[ENVIRONMENT_VARIABLE_CLIENT_SECRET];
    const authority = MICROSOFT_AUTHORITY_BASE_URL + tenantIdentifier;
    const clientConfiguration = {
        auth: {
            clientId: clientIdentifier,
            authority: authority,
            clientSecret: clientSecret,
        },
    };
    confidentialClient = new ConfidentialClientApplication(clientConfiguration);
};

/**
 * Exchanges a user access token for a Microsoft Graph API token using the On-Behalf-Of flow.
 * @param {string} userAccessToken - The user's access token scoped to the BFF API.
 * @returns {Promise<string>} The Microsoft Graph API access token.
 */
const exchangeForGraphToken = async (userAccessToken) => {
    ensureClientInitialized();
    const onBehalfOfRequest = {
        oboAssertion: userAccessToken,
        scopes: [GRAPH_SCOPE_DEFAULT],
    };
    const tokenResponse = await confidentialClient.acquireTokenOnBehalfOf(onBehalfOfRequest);
    const result = tokenResponse.accessToken;
    return result;
};

module.exports = {
    exchangeForGraphToken,
};
