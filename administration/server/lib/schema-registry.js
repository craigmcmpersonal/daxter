const fs = require("fs");
const path = require("path");

const {
    FORM_SCHEMA_FILE_PATTERN,
    FORM_SCHEMA_GLOB_PATTERN,
    SCHEMA_DIRECTORY_RELATIVE_PATH,
    SCHEMA_PROPERTY_DEFAULT,
    SCHEMA_PROPERTY_DESCRIPTION,
    SCHEMA_PROPERTY_ENTRA_EXTERNAL_ID_OBJECT_ATTRIBUTE,
    SCHEMA_PROPERTY_ENTRA_EXTERNAL_ID_TYPE,
    SCHEMA_PROPERTY_PROPERTIES,
    SCHEMA_PROPERTY_SEARCHABLE,
    SCHEMA_PROPERTY_TITLE,
    SCHEMA_PROPERTY_TYPE,
    UI_SCHEMA_FILE_PATTERN,
} = require("./constants.js");
const { log, warn } = require("./utilities.js");

/** @type {Map<string, object>} */
const formSchemasByTypeName = new Map();

/** @type {Map<string, object>} */
const uiSchemasByTypeName = new Map();

/** @type {Map<string, string>} */
const entraExternalIdTypesByTypeName = new Map();

/** @type {Map<string, Array<{daxterPropertyName: string, entraAttributeName: string}>>} */
const entraPropertyMappingsByTypeName = new Map();

/** @type {Map<string, Array<{daxterPropertyName: string, entraAttributeName: string}>>} */
const searchablePropertiesByTypeName = new Map();

/** @type {Map<string, Map<string, *>>} */
const defaultValuesByTypeName = new Map();

/** @type {Array<{name: string, title: string}>} */
const typeDescriptors = [];

/**
 * Extracts the type name from a form schema file name.
 * @param {string} fileName - The file name to extract the type name from.
 * @returns {string} The extracted type name.
 */
const extractTypeName = (fileName) => {
    const result = fileName.replace(FORM_SCHEMA_FILE_PATTERN, "");
    return result;
};

/**
 * Builds the path to the UI schema file for a given type name.
 * @param {string} schemaDirectoryPath - The path to the schema directory.
 * @param {string} typeName - The type name.
 * @returns {string} The path to the UI schema file.
 */
const buildUiSchemaFilePath = (schemaDirectoryPath, typeName) => {
    const result = path.join(schemaDirectoryPath, typeName + UI_SCHEMA_FILE_PATTERN);
    return result;
};

/**
 * Reads and parses a JSON file.
 * @param {string} filePath - The path to the JSON file.
 * @returns {object} The parsed JSON object.
 */
const readJsonFile = (filePath) => {
    const fileContent = fs.readFileSync(filePath, "utf-8");
    const result = JSON.parse(fileContent);
    return result;
};

/**
 * Indexes the Entra property mappings for a given form schema.
 * @param {object} formSchema - The parsed form schema object.
 * @returns {Array<{daxterPropertyName: string, entraAttributeName: string}>}
 */
const indexEntraPropertyMappings = (formSchema) => {
    const properties = formSchema[SCHEMA_PROPERTY_PROPERTIES];
    const result = [];
    const propertyNames = Object.keys(properties);
    for (const item of propertyNames) {
        const propertySchema = properties[item];
        const entraAttribute = propertySchema[SCHEMA_PROPERTY_ENTRA_EXTERNAL_ID_OBJECT_ATTRIBUTE];
        if (entraAttribute) {
            result.push({
                daxterPropertyName: item,
                entraAttributeName: entraAttribute,
            });
        }
    }
    return result;
};

/**
 * Indexes the searchable properties for a given form schema.
 * @param {object} formSchema - The parsed form schema object.
 * @param {Array<{daxterPropertyName: string, entraAttributeName: string}>} entraPropertyMappings
 * @returns {Array<{daxterPropertyName: string, entraAttributeName: string, propertyType: string, title: string}>}
 */
const indexSearchableProperties = (formSchema, entraPropertyMappings) => {
    const properties = formSchema[SCHEMA_PROPERTY_PROPERTIES];
    const result = [];
    const propertyNames = Object.keys(properties);
    for (const item of propertyNames) {
        const propertySchema = properties[item];
        const isSearchable = propertySchema[SCHEMA_PROPERTY_SEARCHABLE];
        if (isSearchable) {
            const entraMapping = entraPropertyMappings.find(
                (mapping) => mapping.daxterPropertyName === item
            );
            const entraAttributeName = entraMapping ? entraMapping.entraAttributeName : item;
            const propertyType = propertySchema[SCHEMA_PROPERTY_TYPE] || "string";
            const title = propertySchema[SCHEMA_PROPERTY_TITLE] || item;
            result.push({
                daxterPropertyName: item,
                entraAttributeName: entraAttributeName,
                propertyType: propertyType,
                title: title,
            });
        }
    }
    return result;
};

/**
 * Indexes the default values for a given form schema.
 * @param {object} formSchema - The parsed form schema object.
 * @returns {Map<string, *>} A map of property names to default values.
 */
const indexDefaultValues = (formSchema) => {
    const properties = formSchema[SCHEMA_PROPERTY_PROPERTIES];
    const result = new Map();
    const propertyNames = Object.keys(properties);
    for (const item of propertyNames) {
        const propertySchema = properties[item];
        const defaultValue = propertySchema[SCHEMA_PROPERTY_DEFAULT];
        if (defaultValue !== undefined) {
            result.set(item, defaultValue);
        }
    }
    return result;
};

/**
 * Registers a single type from its form schema file.
 * @param {string} schemaDirectoryPath - The path to the schema directory.
 * @param {string} fileName - The form schema file name.
 */
const registerType = (schemaDirectoryPath, fileName) => {
    const typeName = extractTypeName(fileName);
    const formSchemaFilePath = path.join(schemaDirectoryPath, fileName);
    const formSchema = readJsonFile(formSchemaFilePath);
    formSchemasByTypeName.set(typeName, formSchema);

    const uiSchemaFilePath = buildUiSchemaFilePath(schemaDirectoryPath, typeName);
    const uiSchemaFileExists = fs.existsSync(uiSchemaFilePath);
    if (uiSchemaFileExists) {
        const uiSchema = readJsonFile(uiSchemaFilePath);
        uiSchemasByTypeName.set(typeName, uiSchema);
    }

    const entraExternalIdType = formSchema[SCHEMA_PROPERTY_ENTRA_EXTERNAL_ID_TYPE];
    if (entraExternalIdType) {
        entraExternalIdTypesByTypeName.set(typeName, entraExternalIdType);
    }

    const entraPropertyMappings = indexEntraPropertyMappings(formSchema);
    entraPropertyMappingsByTypeName.set(typeName, entraPropertyMappings);

    const searchableProperties = indexSearchableProperties(formSchema, entraPropertyMappings);
    searchablePropertiesByTypeName.set(typeName, searchableProperties);

    const defaultValues = indexDefaultValues(formSchema);
    defaultValuesByTypeName.set(typeName, defaultValues);

    const title = formSchema[SCHEMA_PROPERTY_TITLE] || typeName;
    typeDescriptors.push({ name: typeName, title: title });

    log("Registered type.", { typeName: typeName });
};

/**
 * Loads and indexes all schema files from the schema directory.
 */
const loadSchemas = () => {
    const schemaDirectoryPath = path.resolve(__dirname, SCHEMA_DIRECTORY_RELATIVE_PATH);
    const directoryExists = fs.existsSync(schemaDirectoryPath);
    if (!directoryExists) {
        warn("Schema directory not found.", { schemaDirectoryPath: schemaDirectoryPath });
        return;
    }

    const allFiles = fs.readdirSync(schemaDirectoryPath);
    const formSchemaFiles = allFiles.filter(
        (item) => item.endsWith(FORM_SCHEMA_FILE_PATTERN)
    );

    for (const item of formSchemaFiles) {
        registerType(schemaDirectoryPath, item);
    }

    log("Loaded type schemas.", { schemaCount: formSchemaFiles.length });
};

/**
 * Returns the list of registered type descriptors.
 * @returns {Array<{name: string, title: string}>}
 */
const getTypeNames = () => {
    const result = [...typeDescriptors];
    return result;
};

/**
 * Returns the form schema for the specified type.
 * @param {string} typeName - The type name.
 * @returns {object|undefined} The form schema object, or undefined if not found.
 */
const getFormSchema = (typeName) => {
    const result = formSchemasByTypeName.get(typeName);
    return result;
};

/**
 * Returns the UI schema for the specified type.
 * @param {string} typeName - The type name.
 * @returns {object|undefined} The UI schema object, or undefined if not found.
 */
const getUiSchema = (typeName) => {
    const result = uiSchemasByTypeName.get(typeName);
    return result;
};

/**
 * Returns the Entra External ID object type for the specified type.
 * @param {string} typeName - The type name.
 * @returns {string|undefined} The Entra object type string, or undefined if not found.
 */
const getEntraExternalIdType = (typeName) => {
    const result = entraExternalIdTypesByTypeName.get(typeName);
    return result;
};

/**
 * Returns the Entra property mappings for the specified type.
 * @param {string} typeName - The type name.
 * @returns {Array<{daxterPropertyName: string, entraAttributeName: string}>|undefined}
 */
const getEntraPropertyMappings = (typeName) => {
    const result = entraPropertyMappingsByTypeName.get(typeName);
    return result;
};

/**
 * Returns the searchable properties for the specified type.
 * @param {string} typeName - The type name.
 * @returns {Array<{daxterPropertyName: string, entraAttributeName: string, propertyType: string, title: string}>|undefined}
 */
const getSearchableProperties = (typeName) => {
    const result = searchablePropertiesByTypeName.get(typeName);
    return result;
};

/**
 * Returns an array of searchable property descriptors for the specified type.
 * Each descriptor contains the property name, title, and type for use by the SPA.
 * @param {string} typeName - The type name.
 * @returns {Array<{name: string, title: string, type: string}>|undefined}
 */
const getSearchablePropertyDescriptors = (typeName) => {
    const searchableProperties = searchablePropertiesByTypeName.get(typeName);
    if (!searchableProperties) {
        return undefined;
    }
    const result = searchableProperties.map((item) => ({
        name: item.daxterPropertyName,
        title: item.title,
        type: item.propertyType,
    }));
    return result;
};

/**
 * Returns the default values for the specified type.
 * @param {string} typeName - The type name.
 * @returns {Map<string, *>|undefined}
 */
const getDefaultValues = (typeName) => {
    const result = defaultValuesByTypeName.get(typeName);
    return result;
};

loadSchemas();

module.exports = {
    getDefaultValues,
    getEntraExternalIdType,
    getEntraPropertyMappings,
    getFormSchema,
    getSearchableProperties,
    getSearchablePropertyDescriptors,
    getTypeNames,
    getUiSchema,
};
