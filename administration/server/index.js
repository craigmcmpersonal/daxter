const path = require("path");

const dotenv = require("dotenv");
const dotenvFilePath = path.resolve(__dirname, ".env");
dotenv.config({ path: dotenvFilePath });

const cors = require("cors");
const express = require("express");

const {
    CONTENT_TYPE_JSON,
    DEFAULT_PORT,
    ENDPOINT_API_BASE,
    ENDPOINT_API_TYPES,
    ENDPOINT_HEALTH,
    HEADER_CONTENT_TYPE,
    PRODUCTION_ENVIRONMENT,
    SPA_STATIC_FILES_RELATIVE_PATH,
    STATUS_CODE_INTERNAL_SERVER_ERROR,
    STATUS_CODE_OK,
    STATUS_MESSAGE_HEALTHY,
} = require("./lib/constants.js");
const { startSession } = require("./lib/session.js");
const { log, report } = require("./lib/utilities.js");
const { authenticate } = require("./middleware/authentication.js");
const { objectRouter } = require("./routes/object-routes.js");
const { typesRouter } = require("./routes/types-routes.js");

const application = express();

application.use(cors());
application.use(express.json());

const isProduction = process.env.NODE_ENV === PRODUCTION_ENVIRONMENT;
if (isProduction) {
    const staticFilesPath = path.resolve(__dirname, SPA_STATIC_FILES_RELATIVE_PATH);
    application.use(express.static(staticFilesPath));
}

application.get(ENDPOINT_HEALTH, (request, response) => {
    response
        .status(STATUS_CODE_OK)
        .set(HEADER_CONTENT_TYPE, CONTENT_TYPE_JSON)
        .json({ status: STATUS_MESSAGE_HEALTHY });
});

application.use(ENDPOINT_API_TYPES, authenticate, typesRouter);
application.use(ENDPOINT_API_BASE, authenticate, objectRouter);

if (isProduction) {
    const staticFilesPath = path.resolve(__dirname, SPA_STATIC_FILES_RELATIVE_PATH);
    application.get("*", (request, response) => {
        const indexFilePath = path.join(staticFilesPath, "index.html");
        response.sendFile(indexFilePath);
    });
}

application.use((error, request, response, next) => {
    report("Unhandled error in request pipeline.", error);
    response
        .status(STATUS_CODE_INTERNAL_SERVER_ERROR)
        .json({ error: error.message });
});

const port = process.env.PORT || DEFAULT_PORT;

if (require.main === module) {
    startSession({ userIdentifier: null });
    application.listen(port, () => {
        log("Server listening.", { port: port });
    });
}

module.exports = application;
