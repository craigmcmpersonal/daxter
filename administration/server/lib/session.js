const { randomUUID } = require("crypto");

const session = {
    identifier: null,
    userIdentifier: null,
};

/**
 * Clears the current session state.
 */
const endSession = () => {
    session.identifier = null;
    session.userIdentifier = null;
};

/**
 * Starts a new session with a generated identifier.
 * @param {{userIdentifier: string|null}} options - The session options.
 * @returns {string} The generated session identifier.
 */
const startSession = ({ userIdentifier }) => {
    session.identifier = randomUUID();
    session.userIdentifier = userIdentifier ?? null;
    const result = session.identifier;
    return result;
};

module.exports = {
    endSession,
    session,
    startSession,
};
