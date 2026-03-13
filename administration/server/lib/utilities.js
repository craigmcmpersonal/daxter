const {
    LOG_LEVEL_ERROR,
    LOG_LEVEL_INFORMATION,
    LOG_LEVEL_WARNING,
} = require("./constants.js");
const { session } = require("./session.js");

/**
 * Builds a structured JSON log entry string.
 * @param {string} level - The log level.
 * @param {string} message - The log message.
 * @param {object} [context] - Optional contextual data.
 * @returns {string} The serialized JSON log entry.
 */
const buildLogEntry = (level, message, context) => {
    const timestamp = new Date().toISOString();
    const entry = { timestamp, level, message };
    if (session.identifier) {
        entry.sessionIdentifier = session.identifier;
    }
    if (session.userIdentifier) {
        entry.userIdentifier = session.userIdentifier;
    }
    if (context) {
        entry.context = context;
    }
    const result = JSON.stringify(entry);
    return result;
};

/**
 * Extracts key fields from an Error object for structured logging.
 * @param {Error} error - The error to serialize.
 * @returns {object} An object containing the error's message, stack, and optional code/statusCode.
 */
const serializeError = (error) => {
    const result = {
        message: error.message,
        stack: error.stack,
    };
    if (error.code) {
        result.code = error.code;
    }
    if (error.statusCode) {
        result.statusCode = error.statusCode;
    }
    return result;
};

/**
 * Logs a structured informational message to the console.
 * @param {string} message - The message to log.
 * @param {object} [context] - Optional contextual data.
 */
const log = (message, context) => {
    const entry = buildLogEntry(LOG_LEVEL_INFORMATION, message, context);
    console.log(entry);
};

/**
 * Logs a structured error message and optional error object to the console.
 * @param {string} message - The error message to log.
 * @param {Error} [error] - An optional error object to log.
 * @param {object} [context] - Optional contextual data.
 */
const report = (message, error, context) => {
    const errorDetails = error ? serializeError(error) : undefined;
    const mergedContext = errorDetails
        ? { ...context, error: errorDetails }
        : context;
    const entry = buildLogEntry(LOG_LEVEL_ERROR, message, mergedContext);
    console.error(entry);
};

/**
 * Logs a structured warning message to the console.
 * @param {string} message - The warning message to log.
 * @param {object} [context] - Optional contextual data.
 */
const warn = (message, context) => {
    const entry = buildLogEntry(LOG_LEVEL_WARNING, message, context);
    console.warn(entry);
};

module.exports = {
    log,
    report,
    warn,
};
