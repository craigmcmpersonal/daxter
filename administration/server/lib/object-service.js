const {
    ODATA_FILTER_EQUALS_BOOLEAN_TEMPLATE,
    PROPERTY_TYPE_BOOLEAN,
    SCHEMA_PROPERTY_PROPERTIES,
    STATUS_CODE_PRECONDITION_FAILED,
} = require("./constants.js");
const {
    createGroup,
    deleteGroup,
    retrieveGroup,
    searchGroups,
    updateGroup,
} = require("./entra-external-id-client.js");
const {
    getEntraExternalIdType,
    getEntraPropertyMappings,
    getFormSchema,
    getSearchableProperties,
} = require("./schema-registry.js");
const {
    acquireLease,
    checkETag,
    deleteBlob,
    downloadBlob,
    ensureContainerExists,
    releaseLease,
    uploadBlob,
    uploadBlobWithLease,
} = require("./storage-client.js");
const { log, report } = require("./utilities.js");

const ENTRA_ATTRIBUTE_OBJECT_ID = "objectId";
const ENTRA_TYPE_GROUP = "group";
const ENTRA_RESPONSE_ATTRIBUTE_ID = "id";
const ODATA_FILTER_OR_SEPARATOR = " or ";
const ODATA_FILTER_STARTS_WITH_TEMPLATE = "startsWith({attributeName},'{searchTerm}')";
const PROPERTY_TYPE_STRING = "string";

/**
 * Extracts Entra-mapped properties from the submitted object data.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} propertyMappings
 * @param {object} objectData - The submitted object data.
 * @returns {object} The Entra properties mapped to their Entra attribute names.
 */
const extractEntraProperties = (propertyMappings, objectData) => {
    const result = {};
    for (const item of propertyMappings) {
        const isIdentifierProperty = item.entraAttributeName === ENTRA_ATTRIBUTE_OBJECT_ID;
        if (isIdentifierProperty) {
            continue;
        }
        const hasProperty = objectData.hasOwnProperty(item.daxterPropertyName);
        if (hasProperty) {
            result[item.entraAttributeName] = objectData[item.daxterPropertyName];
        }
    }
    return result;
};

/**
 * Removes Entra-mapped properties from the object data to produce blob-only content.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} propertyMappings
 * @param {object} objectData - The submitted object data.
 * @returns {object} The object data with Entra-mapped properties removed.
 */
const removeMappedProperties = (propertyMappings, objectData) => {
    const result = { ...objectData };
    for (const item of propertyMappings) {
        delete result[item.daxterPropertyName];
    }
    return result;
};

/**
 * Builds a merged object from Entra attributes and blob content.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} propertyMappings
 * @param {object} entraObject - The Entra External ID object attributes.
 * @param {object} blobContent - The blob JSON content.
 * @returns {object} The merged Daxter object.
 */
const buildMergedObject = (propertyMappings, entraObject, blobContent) => {
    const result = { ...blobContent };
    for (const item of propertyMappings) {
        const isIdentifierProperty = item.entraAttributeName === ENTRA_ATTRIBUTE_OBJECT_ID;
        if (isIdentifierProperty) {
            result[item.daxterPropertyName] = entraObject[ENTRA_RESPONSE_ATTRIBUTE_ID];
            continue;
        }
        const entraValue = entraObject[item.entraAttributeName];
        if (entraValue !== undefined) {
            result[item.daxterPropertyName] = entraValue;
        }
    }
    return result;
};

/**
 * Builds the list of Entra attribute names to retrieve for a type.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} propertyMappings
 * @returns {Array<string>} The Entra attribute names to select.
 */
const buildEntraAttributeNames = (propertyMappings) => {
    const result = [];
    for (const item of propertyMappings) {
        const isIdentifierProperty = item.entraAttributeName === ENTRA_ATTRIBUTE_OBJECT_ID;
        if (isIdentifierProperty) {
            result.push(ENTRA_RESPONSE_ATTRIBUTE_ID);
            continue;
        }
        result.push(item.entraAttributeName);
    }
    return result;
};

/**
 * Invokes the type processor for the given type, if one exists.
 * @param {string} typeName - The Daxter type name.
 * @param {string} objectIdentifier - The object identifier to process.
 * @returns {void}
 */
const invokeTypeProcessor = (typeName, objectIdentifier) => {
    try {
        const processorPath = "../type-processors/" + typeName + ".js";
        const processor = require(processorPath);
        const processFunction = processor.process;
        if (processFunction) {
            processFunction(objectIdentifier).catch((error) => {
                report("Type processor failed.", error, { typeName: typeName });
            });
        }
    } catch (error) {
        log("No type processor found; skipping post-processing.", { typeName: typeName });
    }
};

/**
 * Builds an OData filter expression for a single attribute based on its type.
 * For boolean attributes, builds an equality filter. For string attributes, builds a startsWith filter.
 * @param {{daxterPropertyName: string, entraAttributeName: string, propertyType: string, title: string}} searchableProperty
 * @param {object} formSchema - The form schema for the type.
 * @param {string} searchTerm - The search term.
 * @returns {string} The OData filter expression.
 */
const buildAttributeSearchFilter = (searchableProperty, formSchema, searchTerm) => {
    const isBooleanProperty = searchableProperty.propertyType === PROPERTY_TYPE_BOOLEAN;
    if (isBooleanProperty) {
        const result = ODATA_FILTER_EQUALS_BOOLEAN_TEMPLATE
            .replace("{attributeName}", searchableProperty.entraAttributeName)
            .replace("{value}", searchTerm);
        return result;
    }
    const result = ODATA_FILTER_STARTS_WITH_TEMPLATE
        .replace("{attributeName}", searchableProperty.entraAttributeName)
        .replace("{searchTerm}", searchTerm);
    return result;
};

/**
 * Builds an OData filter expression for searching by searchable string properties.
 * Only string-type properties support the startsWith filter in OData.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} searchableProperties
 * @param {object} formSchema - The form schema for the type.
 * @param {string} searchTerm - The search term.
 * @returns {string} The OData filter expression.
 */
const buildSearchFilter = (searchableProperties, formSchema, searchTerm) => {
    const schemaProperties = formSchema[SCHEMA_PROPERTY_PROPERTIES];
    const filterClauses = [];
    for (const item of searchableProperties) {
        const isIdentifierProperty = item.entraAttributeName === ENTRA_ATTRIBUTE_OBJECT_ID;
        if (isIdentifierProperty) {
            continue;
        }
        const propertySchema = schemaProperties[item.daxterPropertyName];
        const propertyType = propertySchema ? propertySchema.type : undefined;
        const isStringProperty = propertyType === PROPERTY_TYPE_STRING;
        if (!isStringProperty) {
            continue;
        }
        const clause = ODATA_FILTER_STARTS_WITH_TEMPLATE
            .replace("{attributeName}", item.entraAttributeName)
            .replace("{searchTerm}", searchTerm);
        filterClauses.push(clause);
    }
    const result = filterClauses.join(ODATA_FILTER_OR_SEPARATOR);
    return result;
};

/**
 * Maps Entra search results to Daxter summary objects using searchable property mappings.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} searchableProperties
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} propertyMappings
 * @param {Array<object>} entraResults - The Entra search results.
 * @returns {Array<object>} The mapped summary objects.
 */
const mapSearchResults = (searchableProperties, propertyMappings, entraResults) => {
    const result = [];
    for (const item of entraResults) {
        const summaryObject = {};
        for (const searchableProperty of searchableProperties) {
            const isIdentifierProperty = searchableProperty.entraAttributeName === ENTRA_ATTRIBUTE_OBJECT_ID;
            if (isIdentifierProperty) {
                summaryObject[searchableProperty.daxterPropertyName] = item[ENTRA_RESPONSE_ATTRIBUTE_ID];
                continue;
            }
            const entraValue = item[searchableProperty.entraAttributeName];
            if (entraValue !== undefined) {
                summaryObject[searchableProperty.daxterPropertyName] = entraValue;
            }
        }
        result.push(summaryObject);
    }
    return result;
};

/**
 * Filters Entra search results by checking whether the specified attribute value
 * contains the search term as a substring (case-insensitive).
 * @param {Array<object>} entraResults - The Entra search results.
 * @param {string} entraAttributeName - The Entra attribute name to filter on.
 * @param {string} searchTerm - The search term to match as a substring.
 * @returns {Array<object>} The filtered results.
 */
const postFilterResultsBySubstring = (entraResults, entraAttributeName, searchTerm) => {
    const lowerCaseSearchTerm = searchTerm.toLowerCase();
    const result = entraResults.filter((item) => {
        const attributeValue = item[entraAttributeName];
        if (attributeValue === undefined || attributeValue === null) {
            return false;
        }
        const lowerCaseValue = String(attributeValue).toLowerCase();
        const containsSearchTerm = lowerCaseValue.includes(lowerCaseSearchTerm);
        return containsSearchTerm;
    });
    return result;
};

/**
 * Creates a new Daxter object by creating an Entra External ID object and storing blob content.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} typeName - The Daxter type name.
 * @param {object} objectData - The submitted object data.
 * @returns {Promise<{object: object, etag: string}>} The created object and its ETag.
 */
const createObject = async (accessToken, typeName, objectData) => {
    const propertyMappings = getEntraPropertyMappings(typeName);
    const entraProperties = extractEntraProperties(propertyMappings, objectData);
    const entraObject = await createGroup(accessToken, entraProperties);
    const objectIdentifier = entraObject[ENTRA_RESPONSE_ATTRIBUTE_ID];

    const blobContent = removeMappedProperties(propertyMappings, objectData);
    await ensureContainerExists(typeName);
    const etag = await uploadBlob(typeName, objectIdentifier, blobContent);

    const mergedObject = buildMergedObject(propertyMappings, entraObject, blobContent);

    invokeTypeProcessor(typeName, objectIdentifier);

    const result = { object: mergedObject, etag: etag };
    return result;
};

/**
 * Deletes a Daxter object from both Entra External ID and Azure Blob Storage.
 * The Entra object is deleted first to avoid orphaned security objects on partial failure.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} typeName - The Daxter type name.
 * @param {string} identifier - The object identifier.
 * @returns {Promise<void>}
 */
const deleteObject = async (accessToken, typeName, identifier) => {
    const entraExternalIdType = getEntraExternalIdType(typeName);
    const isGroupType = entraExternalIdType === ENTRA_TYPE_GROUP;
    if (isGroupType) {
        await deleteGroup(accessToken, identifier);
    }
    await deleteBlob(typeName, identifier);
};

/**
 * Retrieves a Daxter object by merging Entra External ID attributes and blob content.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} typeName - The Daxter type name.
 * @param {string} identifier - The object identifier.
 * @returns {Promise<{object: object, etag: string}>} The retrieved object and its ETag.
 */
const retrieveObject = async (accessToken, typeName, identifier) => {
    const propertyMappings = getEntraPropertyMappings(typeName);
    const entraAttributeNames = buildEntraAttributeNames(propertyMappings);
    const entraObject = await retrieveGroup(accessToken, identifier, entraAttributeNames);

    const blobResult = await downloadBlob(typeName, identifier);
    const blobContent = blobResult.content;
    const etag = blobResult.etag;

    const mergedObject = buildMergedObject(propertyMappings, entraObject, blobContent);

    const result = { object: mergedObject, etag: etag };
    return result;
};

/**
 * Updates a Daxter object with ETag-based concurrency control.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} typeName - The Daxter type name.
 * @param {string} identifier - The object identifier.
 * @param {object} objectData - The updated object data.
 * @param {string} etag - The expected ETag for concurrency control.
 * @returns {Promise<{object: object, etag: string}>} The updated object and its new ETag.
 */
const updateObject = async (accessToken, typeName, identifier, objectData, etag) => {
    const etagIsCurrent = await checkETag(typeName, identifier, etag);
    if (!etagIsCurrent) {
        const error = new Error("The object has been modified by another user.");
        error.statusCode = STATUS_CODE_PRECONDITION_FAILED;
        throw error;
    }

    const leaseIdentifier = await acquireLease(typeName, identifier);
    let leaseReleased = false;

    try {
        const propertyMappings = getEntraPropertyMappings(typeName);
        const entraProperties = extractEntraProperties(propertyMappings, objectData);
        await updateGroup(accessToken, identifier, entraProperties);

        const blobContent = removeMappedProperties(propertyMappings, objectData);
        const newEtag = await uploadBlobWithLease(typeName, identifier, blobContent, leaseIdentifier);

        await releaseLease(typeName, identifier, leaseIdentifier);
        leaseReleased = true;

        const entraAttributeNames = buildEntraAttributeNames(propertyMappings);
        const entraObject = await retrieveGroup(accessToken, identifier, entraAttributeNames);
        const mergedObject = buildMergedObject(propertyMappings, entraObject, blobContent);

        invokeTypeProcessor(typeName, identifier);

        const result = { object: mergedObject, etag: newEtag };
        return result;
    } catch (error) {
        if (!leaseReleased) {
            try {
                await releaseLease(typeName, identifier, leaseIdentifier);
            } catch (releaseError) {
                report("Failed to release lease during error handling.", releaseError, { typeName: typeName, objectIdentifier: identifier });
            }
        }
        throw error;
    }
};

/**
 * Searches for a Daxter object by identifier using direct retrieval.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string, propertyType: string, title: string}>} searchableProperties
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} propertyMappings
 * @param {string} searchTerm - The identifier to search for.
 * @returns {Promise<Array<object>>} Array containing the matching object, or empty if not found.
 */
const searchByIdentifier = async (accessToken, searchableProperties, propertyMappings, searchTerm) => {
    try {
        const searchableAttributeNames = buildEntraAttributeNames(searchableProperties);
        const entraObject = await retrieveGroup(accessToken, searchTerm, searchableAttributeNames);
        const result = mapSearchResults(searchableProperties, propertyMappings, [entraObject]);
        return result;
    } catch (error) {
        const result = [];
        return result;
    }
};

/**
 * Searches for Daxter objects by a single attribute.
 * For boolean attributes, uses an equality filter. For string attributes, uses startsWith
 * with post-filtering for substring matching.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} attributeName - The Daxter property name to search by.
 * @param {string} searchTerm - The search term.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string, propertyType: string, title: string}>} searchableProperties
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} propertyMappings
 * @param {object} formSchema - The form schema for the type.
 * @returns {Promise<Array<object>>} Array of summary objects with searchable fields.
 */
const searchByAttribute = async (accessToken, attributeName, searchTerm, searchableProperties, propertyMappings, formSchema) => {
    const searchableProperty = searchableProperties.find(
        (item) => item.daxterPropertyName === attributeName
    );
    if (!searchableProperty) {
        const result = [];
        return result;
    }
    const isIdentifierSearch = searchableProperty.entraAttributeName === ENTRA_ATTRIBUTE_OBJECT_ID;
    if (isIdentifierSearch) {
        const result = await searchByIdentifier(accessToken, searchableProperties, propertyMappings, searchTerm);
        return result;
    }
    const filterExpression = buildAttributeSearchFilter(searchableProperty, formSchema, searchTerm);
    const searchableAttributeNames = buildEntraAttributeNames(searchableProperties);
    const entraResults = await searchGroups(accessToken, filterExpression, searchableAttributeNames);
    const isBooleanProperty = searchableProperty.propertyType === PROPERTY_TYPE_BOOLEAN;
    const filteredResults = isBooleanProperty
        ? entraResults
        : postFilterResultsBySubstring(entraResults, searchableProperty.entraAttributeName, searchTerm);
    const result = mapSearchResults(searchableProperties, propertyMappings, filteredResults);
    return result;
};

/**
 * Searches for Daxter objects by querying Entra External ID.
 * When attributeName is provided, filters by that single attribute.
 * When attributeName is absent, preserves existing multi-attribute behavior.
 * @param {string} accessToken - The bearer token for Graph API calls.
 * @param {string} typeName - The Daxter type name.
 * @param {string} searchTerm - The search term.
 * @param {string} [attributeName] - Optional attribute name to search by.
 * @returns {Promise<Array<object>>} Array of summary objects with searchable fields.
 */
const searchObjects = async (accessToken, typeName, searchTerm, attributeName) => {
    const propertyMappings = getEntraPropertyMappings(typeName);
    const searchableProperties = getSearchableProperties(typeName);
    const formSchema = getFormSchema(typeName);
    if (attributeName) {
        const result = await searchByAttribute(accessToken, attributeName, searchTerm, searchableProperties, propertyMappings, formSchema);
        return result;
    }
    const filterExpression = buildSearchFilter(searchableProperties, formSchema, searchTerm);
    const searchableAttributeNames = buildEntraAttributeNames(searchableProperties);
    const entraResults = await searchGroups(accessToken, filterExpression, searchableAttributeNames);
    const result = mapSearchResults(searchableProperties, propertyMappings, entraResults);
    return result;
};

module.exports = {
    createObject,
    deleteObject,
    retrieveObject,
    searchObjects,
    updateObject,
};
