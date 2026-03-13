const express = require("express");

const {
    ERROR_MESSAGE_IF_MATCH_HEADER_REQUIRED,
    ERROR_MESSAGE_LEASE_CONFLICT,
    ERROR_MESSAGE_OBJECT_NOT_FOUND,
    ERROR_MESSAGE_SEARCH_TERM_REQUIRED,
    ERROR_MESSAGE_TYPE_NOT_FOUND,
    HEADER_ETAG,
    HEADER_IF_MATCH,
    QUERY_PARAMETER_ATTRIBUTE,
    QUERY_PARAMETER_SEARCH,
    REQUEST_PROPERTY_ACCESS_TOKEN,
    ROUTE_PARAMETER_IDENTIFIER,
    ROUTE_PARAMETER_TYPE_NAME,
    STATUS_CODE_BAD_REQUEST,
    STATUS_CODE_CONFLICT,
    STATUS_CODE_CREATED,
    STATUS_CODE_INTERNAL_SERVER_ERROR,
    STATUS_CODE_NOT_FOUND,
    STATUS_CODE_OK,
    STATUS_CODE_PRECONDITION_FAILED,
    STORAGE_ERROR_BLOB_NOT_FOUND,
    STORAGE_ERROR_LEASE_ALREADY_PRESENT,
} = require("../lib/constants.js");
const {
    createObject,
    deleteObject,
    retrieveObject,
    searchObjects,
    updateObject,
} = require("../lib/object-service.js");
const {
    getFormSchema,
} = require("../lib/schema-registry.js");
const { report } = require("../lib/utilities.js");

const objectRouter = express.Router();

/**
 * Checks whether the specified type exists in the schema registry.
 * @param {string} typeName - The type name to check.
 * @returns {boolean} True if the type exists, false otherwise.
 */
const typeExists = (typeName) => {
    const formSchema = getFormSchema(typeName);
    const result = formSchema !== undefined;
    return result;
};

/**
 * Determines the appropriate HTTP status code for an error.
 * @param {Error} error - The error to inspect.
 * @returns {number} The HTTP status code.
 */
const determineErrorStatusCode = (error) => {
    let result = STATUS_CODE_INTERNAL_SERVER_ERROR;
    if (error.statusCode) {
        result = error.statusCode;
    } else {
        const errorCode = error.code || "";
        if (errorCode === STORAGE_ERROR_BLOB_NOT_FOUND) {
            result = STATUS_CODE_NOT_FOUND;
        } else if (errorCode === STORAGE_ERROR_LEASE_ALREADY_PRESENT) {
            result = STATUS_CODE_CONFLICT;
        }
    }
    return result;
};

/**
 * Determines the appropriate error message for an error.
 * @param {Error} error - The error to inspect.
 * @returns {string} The error message.
 */
const determineErrorMessage = (error) => {
    const errorCode = error.code || "";
    let result = error.message;
    if (errorCode === STORAGE_ERROR_BLOB_NOT_FOUND) {
        result = ERROR_MESSAGE_OBJECT_NOT_FOUND;
    } else if (errorCode === STORAGE_ERROR_LEASE_ALREADY_PRESENT) {
        result = ERROR_MESSAGE_LEASE_CONFLICT;
    }
    return result;
};

/**
 * POST /api/:typeName
 * Creates a new Daxter object.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleCreateObject = async (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const typeIsValid = typeExists(typeName);
    if (!typeIsValid) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    try {
        const accessToken = request[REQUEST_PROPERTY_ACCESS_TOKEN];
        const objectData = request.body;
        const createResult = await createObject(accessToken, typeName, objectData);
        response
            .status(STATUS_CODE_CREATED)
            .set(HEADER_ETAG, createResult.etag)
            .json(createResult.object);
    } catch (error) {
        report("Failed to create object.", error, { typeName: typeName });
        const statusCode = determineErrorStatusCode(error);
        const errorMessage = determineErrorMessage(error);
        response.status(statusCode).json({ error: errorMessage });
    }
};

/**
 * DELETE /api/:typeName/:identifier
 * Deletes a Daxter object.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleDeleteObject = async (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const typeIsValid = typeExists(typeName);
    if (!typeIsValid) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    try {
        const accessToken = request[REQUEST_PROPERTY_ACCESS_TOKEN];
        const identifier = request.params[ROUTE_PARAMETER_IDENTIFIER];
        await deleteObject(accessToken, typeName, identifier);
        response.status(STATUS_CODE_OK).json({});
    } catch (error) {
        report("Failed to delete object.", error, { typeName: typeName });
        const statusCode = determineErrorStatusCode(error);
        const errorMessage = determineErrorMessage(error);
        response.status(statusCode).json({ error: errorMessage });
    }
};

/**
 * GET /api/:typeName/:identifier
 * Retrieves a single Daxter object by identifier.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleRetrieveObject = async (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const typeIsValid = typeExists(typeName);
    if (!typeIsValid) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    try {
        const accessToken = request[REQUEST_PROPERTY_ACCESS_TOKEN];
        const identifier = request.params[ROUTE_PARAMETER_IDENTIFIER];
        const retrieveResult = await retrieveObject(accessToken, typeName, identifier);
        response
            .status(STATUS_CODE_OK)
            .set(HEADER_ETAG, retrieveResult.etag)
            .json(retrieveResult.object);
    } catch (error) {
        report("Failed to retrieve object.", error, { typeName: typeName });
        const statusCode = determineErrorStatusCode(error);
        const errorMessage = determineErrorMessage(error);
        response.status(statusCode).json({ error: errorMessage });
    }
};

/**
 * GET /api/:typeName?search=:term
 * Searches for objects of the specified type.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleSearchObjects = async (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const typeIsValid = typeExists(typeName);
    if (!typeIsValid) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    const searchTerm = request.query[QUERY_PARAMETER_SEARCH];
    if (!searchTerm) {
        response
            .status(STATUS_CODE_BAD_REQUEST)
            .json({ error: ERROR_MESSAGE_SEARCH_TERM_REQUIRED });
        return;
    }
    try {
        const accessToken = request[REQUEST_PROPERTY_ACCESS_TOKEN];
        const attributeName = request.query[QUERY_PARAMETER_ATTRIBUTE];
        const searchResults = await searchObjects(accessToken, typeName, searchTerm, attributeName);
        response.status(STATUS_CODE_OK).json(searchResults);
    } catch (error) {
        report("Failed to search objects.", error, { typeName: typeName });
        const statusCode = determineErrorStatusCode(error);
        const errorMessage = determineErrorMessage(error);
        response.status(statusCode).json({ error: errorMessage });
    }
};

/**
 * PUT /api/:typeName/:identifier
 * Updates an existing Daxter object.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleUpdateObject = async (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const typeIsValid = typeExists(typeName);
    if (!typeIsValid) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    const etag = request.headers[HEADER_IF_MATCH];
    if (!etag) {
        response
            .status(STATUS_CODE_BAD_REQUEST)
            .json({ error: ERROR_MESSAGE_IF_MATCH_HEADER_REQUIRED });
        return;
    }
    try {
        const accessToken = request[REQUEST_PROPERTY_ACCESS_TOKEN];
        const identifier = request.params[ROUTE_PARAMETER_IDENTIFIER];
        const objectData = request.body;
        const updateResult = await updateObject(accessToken, typeName, identifier, objectData, etag);
        response
            .status(STATUS_CODE_OK)
            .set(HEADER_ETAG, updateResult.etag)
            .json(updateResult.object);
    } catch (error) {
        report("Failed to update object.", error, { typeName: typeName });
        const statusCode = determineErrorStatusCode(error);
        const errorMessage = determineErrorMessage(error);
        response.status(statusCode).json({ error: errorMessage });
    }
};

objectRouter.delete("/:typeName/:identifier", handleDeleteObject);
objectRouter.get("/:typeName", handleSearchObjects);
objectRouter.get("/:typeName/:identifier", handleRetrieveObject);
objectRouter.post("/:typeName", handleCreateObject);
objectRouter.put("/:typeName/:identifier", handleUpdateObject);

module.exports = { objectRouter };
