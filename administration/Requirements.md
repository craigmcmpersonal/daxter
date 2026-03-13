Daxter is a delegated administration solution for Microsoft Entra External ID. 

It consists of an administrative user experience and an end-user experience. 

The administrative user experience is for managing organizations to which administration will be delegated. 

For example, Bob works for Carrier Global, which has numerous partner vendors who install its HVAC systems. 
Bob uses daxter's administrative user experience to identify partner vendors like Acme. 
Bob knows that Sally is a manager at Acme. Bob creates an organization representing Acme and delegates administration of Acme users to Sally. 

The administrative user experience consists of a Single Page Application (or SPA), under the client folder, and its backend-for-frontend (or BFF) in the server folder. 

The administrative user experience works in this way: 
- There are various types of objects the user can create, find, retrieve and edit, such as "organization" and "application." These will be referred to as "Daxter types" and instances of Daxter types will be referred to as Daxter objects. 
- An object is simply a JSON object. 
- When the administrative user experience is to display an object, it uses react-json-schema-forms to do so. 
- The react-json-schema-forms form schemas and ui schemas are stored in the schema folder. For example, the form schema for organization objects is schema/organization-form-schema.json and the ui schema is organization-ui-schema.json. The form and ui schemas of additional types of objects will be defined later. 

All objects are stored as Azure Storage Blobs. A connection string for an Azure Storage instance for use in production is provided in server/.env. A connection string for an Azure Storage instance for use in tests is provided in test/.env

In addition to being stored as Azure Storage Blobs, most objects are also represented by objects in Entra External ID. For example, when an organization is created, a security group is created in Entra External ID, and an Azure Storage Blob named with the identifier of the Entra External ID group is created in Azure Storage. 
- The x-entra-external-id-type in the form schema of a type specifies the type of Entra External ID object corresponding to the Daxter object. For example, the x-entra-external-id-type value for in organization-form-schema.json is "group" signifying that every daxter organization is represented by a group in Entra External ID. 
- The x-entra-external-id-object-attribute in the form schema of a type specifies the Entra External ID attribute corresponding to a property of a Daxter object. For example, according to organization-form-schema.json, a Daxter organization has a description property and the value of that description property is stored in the description attribute of the External ID group. 
- If an Daxter property is stored in an Entra External ID attribute, then that property is never written to the JSON of the Azure Storage Blob. So, if a user submits the JSON for a Daxter organization, and that JSON includes a value for the "description" property and values for the "domains" property, then the value of the description property is persisted to Entra External ID, and removed from the JSON, which is then stored in Azure Blob Storage. The JSON stored in the Azure Storage Blob will include the domains property. When the organization is to be retrieved, the JSON shown to the user will have the domain property from the Azure Storage Blob JSON and the description from the Entra External ID object. 


## The SPA
The SPA is a Vite React TypeScript application using the shadcn/ui design system with Tailwind CSS. 
Users are authenticated using the Microsoft Authentication Library (MSAL) using the tenant and application identified in client/.env. 
Users select from a list of Daxter types, determined by the types defined in schema/*-form-schema.json files, search for objects of that type, edit objects of that type and create objects of that type. 

## The BFF
The BFF is a Node Express.JS JavaScript JSON Web service. 
The BFF uses ETAGs to verify that a request to PUT a Daxter object is not stale. First, it checks if the ETAG is current for the Azure Storage Blob, and only if it is, locks the blob, updates the Entra External ID object, and finally updates the Azrue Storage Blob. 
After storing the object, the BFF asynchronously executes the process(objectIdentifier) function of module specific to the type of the object. That is, for each type of object defined in the schema folder, there should be a corresponding .js module, such as organization.js, with a process(objectIdentifier) function for processing the new or updated object. By default, the process(objectIdentifier) function will do nothing; it is a type-specific extensibility point for later development. 