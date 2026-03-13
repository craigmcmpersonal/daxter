const path = require("node:path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING = "STORAGE_CONNECTION_STRING";
const ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER = "TENANT_IDENTIFIER";
const ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER = "CLIENT_IDENTIFIER";

const SERVER_DOTENV_RELATIVE_PATH = "../../server/.env";
const TEST_DOTENV_RELATIVE_PATH = "../.env";

describe("dotenv loading", () => {

    describe("server .env file", () => {
        it("should exist at the expected path", () => {
            const fs = require("node:fs");
            const serverDotenvPath = path.resolve(__dirname, SERVER_DOTENV_RELATIVE_PATH);
            const result = fs.existsSync(serverDotenvPath);
            assert.equal(result, true, `Server .env file not found at ${serverDotenvPath}`);
        });

        it("should parse all required environment variables", () => {
            const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
            const serverDotenvPath = path.resolve(__dirname, SERVER_DOTENV_RELATIVE_PATH);
            const parseResult = dotenv.config({ path: serverDotenvPath });

            assert.equal(parseResult.error, undefined, `dotenv parse error: ${parseResult.error}`);
            assert.ok(parseResult.parsed, "dotenv.parsed is falsy");

            const parsedKeys = Object.keys(parseResult.parsed);
            assert.ok(
                parsedKeys.includes(ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING),
                `Parsed keys ${JSON.stringify(parsedKeys)} do not include ${ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING}`
            );
            assert.ok(
                parsedKeys.includes(ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER),
                `Parsed keys ${JSON.stringify(parsedKeys)} do not include ${ENVIRONMENT_VARIABLE_TENANT_IDENTIFIER}`
            );
            assert.ok(
                parsedKeys.includes(ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER),
                `Parsed keys ${JSON.stringify(parsedKeys)} do not include ${ENVIRONMENT_VARIABLE_CLIENT_IDENTIFIER}`
            );
        });

        it("should produce a non-empty STORAGE_CONNECTION_STRING value", () => {
            const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
            const serverDotenvPath = path.resolve(__dirname, SERVER_DOTENV_RELATIVE_PATH);
            const parseResult = dotenv.config({ path: serverDotenvPath });
            const connectionString = parseResult.parsed[ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING];

            assert.ok(connectionString, "STORAGE_CONNECTION_STRING is empty or undefined");
            assert.ok(
                connectionString.includes("AccountName="),
                `STORAGE_CONNECTION_STRING does not look like a valid Azure Storage connection string: "${connectionString}"`
            );
        });
    });

    describe("test .env file", () => {
        it("should exist at the expected path", () => {
            const fs = require("node:fs");
            const testDotenvPath = path.resolve(__dirname, TEST_DOTENV_RELATIVE_PATH);
            const result = fs.existsSync(testDotenvPath);
            assert.equal(result, true, `Test .env file not found at ${testDotenvPath}`);
        });

        it("should parse STORAGE_CONNECTION_STRING", () => {
            const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
            const testDotenvPath = path.resolve(__dirname, TEST_DOTENV_RELATIVE_PATH);
            const parseResult = dotenv.config({ path: testDotenvPath });

            assert.equal(parseResult.error, undefined, `dotenv parse error: ${parseResult.error}`);
            const connectionString = parseResult.parsed[ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING];
            assert.ok(connectionString, "STORAGE_CONNECTION_STRING is empty or undefined in test .env");
        });
    });

    describe("storage-client initialization", () => {
        it("should initialize BlobServiceClient without error when env is loaded", () => {
            const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
            const testDotenvPath = path.resolve(__dirname, TEST_DOTENV_RELATIVE_PATH);
            dotenv.config({ path: testDotenvPath });

            const { BlobServiceClient } = require(
                path.resolve(__dirname, "../../server/node_modules/@azure/storage-blob")
            );
            const connectionString = process.env[ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING];
            assert.ok(connectionString, "STORAGE_CONNECTION_STRING should be set after dotenv.config()");

            const blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
            assert.ok(blobServiceClient, "BlobServiceClient should be created successfully");
        });
    });
});
