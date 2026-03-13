const jsonwebtoken = require("jsonwebtoken");
const jwksRsa = require("jwks-rsa");

const {
    BEARER_TOKEN_PREFIX,
    DISCOVERY_KEYS_PATH,
    ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER,
    ERROR_MESSAGE_TOKEN_INVALID,
    ERROR_MESSAGE_TOKEN_REQUIRED,
    HEADER_AUTHORIZATION,
    ISSUER_PATH_SUFFIX,
    MICROSOFT_AUTHORITY_BASE_URL,
    REQUEST_PROPERTY_ACCESS_TOKEN,
    STATUS_CODE_UNAUTHORIZED,
} = require("../lib/constants.js");
const { exchangeForGraphToken } = require("../lib/token-exchange.js");
const { report } = require("../lib/utilities.js");

const ALGORITHM_RS256 = "RS256";

/** @type {import("jwks-rsa").JwksClient|null} */
let signingKeyClient = null;

/** @type {string|null} */
let expectedIssuer = null;

/**
 * Initializes the signing key client and issuer on first use.
 */
const ensureInitialized = () => {
    if (signingKeyClient) {
        return;
    }
    const tenantIdentifier = process.env[ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER];
    const jwksUri = MICROSOFT_AUTHORITY_BASE_URL + tenantIdentifier + DISCOVERY_KEYS_PATH;
    expectedIssuer = MICROSOFT_AUTHORITY_BASE_URL + tenantIdentifier + ISSUER_PATH_SUFFIX;
    signingKeyClient = jwksRsa({
        jwksUri: jwksUri,
        cache: true,
        rateLimit: true,
    });
};

/**
 * Express middleware that validates the Authorization Bearer token.
 * Validates signature and issuer against the Entra External ID tenant.
 * Exchanges the user token for a Graph API token via OBO and attaches it to the request.
 * Returns HTTP 401 if the token is missing or invalid.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 * @param {Function} next - The next middleware function.
 */
const authenticate = async (request, response, next) => {
    ensureInitialized();
    const authorizationHeaderValue = request.headers[HEADER_AUTHORIZATION];
    const token = extractBearerToken(authorizationHeaderValue);
    if (!token) {
        response
            .status(STATUS_CODE_UNAUTHORIZED)
            .json({ error: ERROR_MESSAGE_TOKEN_REQUIRED });
        return;
    }
    try {
        await verifyToken(token);
        const graphToken = await exchangeForGraphToken(token);
        request[REQUEST_PROPERTY_ACCESS_TOKEN] = graphToken;
        next();
    } catch (error) {
        report("Token validation failed.", error);
        response
            .status(STATUS_CODE_UNAUTHORIZED)
            .json({ error: ERROR_MESSAGE_TOKEN_INVALID });
    }
};

/**
 * Extracts the bearer token from the Authorization header value.
 * @param {string|undefined} authorizationHeaderValue - The Authorization header value.
 * @returns {string|null} The extracted token, or null if not present or malformed.
 */
const extractBearerToken = (authorizationHeaderValue) => {
    if (!authorizationHeaderValue) {
        return null;
    }
    const hasBearerPrefix = authorizationHeaderValue.startsWith(BEARER_TOKEN_PREFIX);
    if (!hasBearerPrefix) {
        return null;
    }
    const result = authorizationHeaderValue.substring(BEARER_TOKEN_PREFIX.length);
    return result;
};

/**
 * Retrieves the signing key for a given JWT header.
 * @param {object} header - The JWT header containing the key identifier.
 * @param {Function} callback - The callback to invoke with the signing key.
 */
const getSigningKey = (header, callback) => {
    signingKeyClient.getSigningKey(header.kid, (error, key) => {
        if (error) {
            callback(error);
            return;
        }
        const signingKey = key.getPublicKey();
        callback(null, signingKey);
    });
};

/**
 * Verifies a JWT token against the JWKS endpoint with issuer validation.
 * @param {string} token - The JWT token to verify.
 * @returns {Promise<object>} The decoded and verified token payload.
 */
const verifyToken = (token) => {
    const verificationOptions = {
        issuer: expectedIssuer,
        algorithms: [ALGORITHM_RS256],
    };
    const result = new Promise((resolve, reject) => {
        jsonwebtoken.verify(token, getSigningKey, verificationOptions, (error, decoded) => {
            if (error) {
                reject(error);
                return;
            }
            resolve(decoded);
        });
    });
    return result;
};

module.exports = { authenticate };
