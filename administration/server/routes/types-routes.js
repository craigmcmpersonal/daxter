const express = require("express");

const {
    ERROR_MESSAGE_TYPE_NOT_FOUND,
    ROUTE_PARAMETER_TYPE_NAME,
    STATUS_CODE_NOT_FOUND,
    STATUS_CODE_OK,
} = require("../lib/constants.js");
const {
    getFormSchema,
    getSearchablePropertyDescriptors,
    getTypeNames,
    getUiSchema,
} = require("../lib/schema-registry.js");

const typesRouter = express.Router();

/**
 * GET /api/types
 * Returns the list of available Daxter types.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleGetTypes = (request, response) => {
    const result = getTypeNames();
    response.status(STATUS_CODE_OK).json(result);
};

/**
 * GET /api/types/:typeName/form-schema
 * Returns the form schema for the specified type.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleGetFormSchema = (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const formSchema = getFormSchema(typeName);
    if (!formSchema) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    response.status(STATUS_CODE_OK).json(formSchema);
};

/**
 * GET /api/types/:typeName/ui-schema
 * Returns the UI schema for the specified type.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleGetUiSchema = (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const uiSchema = getUiSchema(typeName);
    if (!uiSchema) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    response.status(STATUS_CODE_OK).json(uiSchema);
};

/**
 * GET /api/types/:typeName/searchable-properties
 * Returns the searchable property descriptors for the specified type.
 * @param {object} request - The Express request object.
 * @param {object} response - The Express response object.
 */
const handleGetSearchableProperties = (request, response) => {
    const typeName = request.params[ROUTE_PARAMETER_TYPE_NAME];
    const searchablePropertyDescriptors = getSearchablePropertyDescriptors(typeName);
    if (!searchablePropertyDescriptors) {
        response
            .status(STATUS_CODE_NOT_FOUND)
            .json({ error: ERROR_MESSAGE_TYPE_NOT_FOUND });
        return;
    }
    response.status(STATUS_CODE_OK).json(searchablePropertyDescriptors);
};

typesRouter.get("/", handleGetTypes);
typesRouter.get("/:typeName/form-schema", handleGetFormSchema);
typesRouter.get("/:typeName/searchable-properties", handleGetSearchableProperties);
typesRouter.get("/:typeName/ui-schema", handleGetUiSchema);

module.exports = { typesRouter };
