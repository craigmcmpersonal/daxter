const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
    getDefaultValues,
    getEntraExternalIdType,
    getEntraPropertyMappings,
    getFormSchema,
    getSearchableProperties,
    getSearchablePropertyDescriptors,
    getTypeNames,
    getUiSchema,
} = require("../../server/lib/schema-registry.js");

const EXPECTED_ENTRA_ATTRIBUTE_ACTIVE = "extension_a3621bdf60864e98ace44f698ffe3ca9_active";
const EXPECTED_ENTRA_ATTRIBUTE_DESCRIPTION = "description";
const EXPECTED_ENTRA_ATTRIBUTE_DISPLAY_NAME = "displayName";
const EXPECTED_ENTRA_ATTRIBUTE_OBJECT_ID = "objectId";
const EXPECTED_ENTRA_EXTERNAL_ID_TYPE = "group";
const EXPECTED_TYPE_NAME = "organization";
const EXPECTED_TYPE_TITLE = "Organization";

describe("schema-registry", () => {

    describe("getTypeNames", () => {
        it("should return an array containing the organization type", () => {
            const result = getTypeNames();

            assert.ok(Array.isArray(result));
            const organizationType = result.find(
                (item) => item.name === EXPECTED_TYPE_NAME
            );
            assert.ok(organizationType);
            assert.equal(organizationType.title, EXPECTED_TYPE_TITLE);
        });

        it("should return a new array on each call", () => {
            const firstCall = getTypeNames();
            const secondCall = getTypeNames();

            assert.notStrictEqual(firstCall, secondCall);
        });
    });

    describe("getFormSchema", () => {
        it("should return the form schema for the organization type", () => {
            const result = getFormSchema(EXPECTED_TYPE_NAME);

            assert.ok(result);
            assert.equal(result.title, EXPECTED_TYPE_TITLE);
            assert.ok(result.properties);
        });

        it("should return undefined for an unknown type", () => {
            const result = getFormSchema("nonexistent");

            assert.equal(result, undefined);
        });
    });

    describe("getUiSchema", () => {
        it("should return the UI schema for the organization type", () => {
            const result = getUiSchema(EXPECTED_TYPE_NAME);

            assert.ok(result);
            assert.ok(result.identifier);
        });

        it("should return undefined for an unknown type", () => {
            const result = getUiSchema("nonexistent");

            assert.equal(result, undefined);
        });
    });

    describe("getEntraExternalIdType", () => {
        it("should return 'group' for the organization type", () => {
            const result = getEntraExternalIdType(EXPECTED_TYPE_NAME);

            assert.equal(result, EXPECTED_ENTRA_EXTERNAL_ID_TYPE);
        });

        it("should return undefined for an unknown type", () => {
            const result = getEntraExternalIdType("nonexistent");

            assert.equal(result, undefined);
        });
    });

    describe("getEntraPropertyMappings", () => {
        it("should return mappings for identifier, name, description, and active", () => {
            const result = getEntraPropertyMappings(EXPECTED_TYPE_NAME);

            assert.ok(Array.isArray(result));

            const identifierMapping = result.find(
                (item) => item.daxterPropertyName === "identifier"
            );
            assert.ok(identifierMapping);
            assert.equal(identifierMapping.entraAttributeName, EXPECTED_ENTRA_ATTRIBUTE_OBJECT_ID);

            const nameMapping = result.find(
                (item) => item.daxterPropertyName === "name"
            );
            assert.ok(nameMapping);
            assert.equal(nameMapping.entraAttributeName, EXPECTED_ENTRA_ATTRIBUTE_DISPLAY_NAME);

            const descriptionMapping = result.find(
                (item) => item.daxterPropertyName === "description"
            );
            assert.ok(descriptionMapping);
            assert.equal(descriptionMapping.entraAttributeName, EXPECTED_ENTRA_ATTRIBUTE_DESCRIPTION);

            const activeMapping = result.find(
                (item) => item.daxterPropertyName === "active"
            );
            assert.ok(activeMapping);
            assert.equal(activeMapping.entraAttributeName, EXPECTED_ENTRA_ATTRIBUTE_ACTIVE);
        });

        it("should not include non-Entra properties like domains or applications", () => {
            const result = getEntraPropertyMappings(EXPECTED_TYPE_NAME);

            const domainsMapping = result.find(
                (item) => item.daxterPropertyName === "domains"
            );
            assert.equal(domainsMapping, undefined);

            const applicationsMapping = result.find(
                (item) => item.daxterPropertyName === "applications"
            );
            assert.equal(applicationsMapping, undefined);
        });

        it("should return exactly four Entra-mapped properties for organization", () => {
            const result = getEntraPropertyMappings(EXPECTED_TYPE_NAME);

            assert.equal(result.length, 4);
        });

        it("should return undefined for an unknown type", () => {
            const result = getEntraPropertyMappings("nonexistent");

            assert.equal(result, undefined);
        });
    });

    describe("getSearchableProperties", () => {
        it("should return identifier, name, and active as searchable", () => {
            const result = getSearchableProperties(EXPECTED_TYPE_NAME);

            assert.ok(Array.isArray(result));

            const identifierSearchable = result.find(
                (item) => item.daxterPropertyName === "identifier"
            );
            assert.ok(identifierSearchable);
            assert.equal(identifierSearchable.entraAttributeName, EXPECTED_ENTRA_ATTRIBUTE_OBJECT_ID);

            const nameSearchable = result.find(
                (item) => item.daxterPropertyName === "name"
            );
            assert.ok(nameSearchable);
            assert.equal(nameSearchable.entraAttributeName, EXPECTED_ENTRA_ATTRIBUTE_DISPLAY_NAME);

            const activeSearchable = result.find(
                (item) => item.daxterPropertyName === "active"
            );
            assert.ok(activeSearchable);
            assert.equal(activeSearchable.entraAttributeName, EXPECTED_ENTRA_ATTRIBUTE_ACTIVE);
        });

        it("should return exactly three searchable properties for organization", () => {
            const result = getSearchableProperties(EXPECTED_TYPE_NAME);

            assert.equal(result.length, 3);
        });

        it("should not include description as searchable", () => {
            const result = getSearchableProperties(EXPECTED_TYPE_NAME);

            const descriptionSearchable = result.find(
                (item) => item.daxterPropertyName === "description"
            );
            assert.equal(descriptionSearchable, undefined);
        });

        it("should return undefined for an unknown type", () => {
            const result = getSearchableProperties("nonexistent");

            assert.equal(result, undefined);
        });
    });

    describe("getSearchablePropertyDescriptors", () => {
        it("should return three descriptors for the organization type", () => {
            const result = getSearchablePropertyDescriptors(EXPECTED_TYPE_NAME);

            assert.ok(Array.isArray(result));
            assert.equal(result.length, 3);
        });

        it("should return the identifier descriptor with correct name, title, and type", () => {
            const result = getSearchablePropertyDescriptors(EXPECTED_TYPE_NAME);

            const identifierDescriptor = result.find(
                (item) => item.name === "identifier"
            );
            assert.ok(identifierDescriptor);
            assert.equal(identifierDescriptor.title, "Unique identifier for the organization.");
            assert.equal(identifierDescriptor.type, "string");
        });

        it("should return the name descriptor with correct name, title, and type", () => {
            const result = getSearchablePropertyDescriptors(EXPECTED_TYPE_NAME);

            const nameDescriptor = result.find(
                (item) => item.name === "name"
            );
            assert.ok(nameDescriptor);
            assert.equal(nameDescriptor.title, "Display name of the organization.");
            assert.equal(nameDescriptor.type, "string");
        });

        it("should return the active descriptor with correct name, title, and type", () => {
            const result = getSearchablePropertyDescriptors(EXPECTED_TYPE_NAME);

            const activeDescriptor = result.find(
                (item) => item.name === "active"
            );
            assert.ok(activeDescriptor);
            assert.equal(activeDescriptor.title, "Whether the organization is currently active.");
            assert.equal(activeDescriptor.type, "boolean");
        });

        it("should return undefined for an unknown type", () => {
            const result = getSearchablePropertyDescriptors("nonexistent");

            assert.equal(result, undefined);
        });
    });

    describe("getDefaultValues", () => {
        it("should return a default value of true for active", () => {
            const result = getDefaultValues(EXPECTED_TYPE_NAME);

            assert.ok(result instanceof Map);
            assert.equal(result.get("active"), true);
        });

        it("should contain exactly one default value for organization", () => {
            const result = getDefaultValues(EXPECTED_TYPE_NAME);

            assert.equal(result.size, 1);
        });

        it("should return undefined for an unknown type", () => {
            const result = getDefaultValues("nonexistent");

            assert.equal(result, undefined);
        });
    });
});
