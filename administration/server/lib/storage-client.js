const { BlobServiceClient } = require("@azure/storage-blob");

const {
    BLOB_CONTENT_TYPE,
    DEFAULT_LEASE_DURATION_SECONDS,
    ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING,
} = require("./constants.js");
const { log } = require("./utilities.js");

/** @type {BlobServiceClient|null} */
let blobServiceClient = null;

/**
 * Returns the BlobServiceClient, creating it on first use.
 * @returns {BlobServiceClient} The initialized blob service client.
 */
const getBlobServiceClient = () => {
    if (!blobServiceClient) {
        const connectionString = process.env[ENVIRONMENT_VARIABLE_STORAGE_CONNECTION_STRING];
        blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
    }
    const result = blobServiceClient;
    return result;
};

/**
 * Acquires a lease on a blob.
 * @param {string} containerName - The name of the container.
 * @param {string} blobName - The name of the blob.
 * @returns {Promise<string>} The lease identifier.
 */
const acquireLease = async (containerName, blobName) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);
    const leaseClient = blobClient.getBlobLeaseClient();
    const leaseResponse = await leaseClient.acquireLease(DEFAULT_LEASE_DURATION_SECONDS);
    const result = leaseResponse.leaseId;
    return result;
};

/**
 * Checks whether the current ETag of a blob matches the provided ETag.
 * @param {string} containerName - The name of the container.
 * @param {string} blobName - The name of the blob.
 * @param {string} etag - The ETag to check against.
 * @returns {Promise<boolean>} True if the ETag matches, false otherwise.
 */
const checkETag = async (containerName, blobName, etag) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);
    const properties = await blobClient.getProperties();
    const result = properties.etag === etag;
    return result;
};

/**
 * Deletes a blob from a container.
 * @param {string} containerName - The name of the container.
 * @param {string} blobName - The name of the blob.
 * @returns {Promise<void>}
 */
const deleteBlob = async (containerName, blobName) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);
    await blobClient.delete();
    log("Deleted blob.", { blobName: blobName, containerName: containerName });
};

/**
 * Downloads a blob and returns its content and ETag.
 * @param {string} containerName - The name of the container.
 * @param {string} blobName - The name of the blob.
 * @returns {Promise<{content: object, etag: string}>} The parsed content and ETag.
 */
const downloadBlob = async (containerName, blobName) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);
    const downloadResponse = await blobClient.download();
    const bodyAsText = await streamToString(downloadResponse.readableStreamBody);
    const content = JSON.parse(bodyAsText);
    const etag = downloadResponse.etag;
    const result = { content, etag };
    return result;
};

/**
 * Ensures that a container exists, creating it if necessary.
 * @param {string} containerName - The name of the container.
 * @returns {Promise<void>}
 */
const ensureContainerExists = async (containerName) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const exists = await containerClient.exists();
    if (!exists) {
        await containerClient.create();
        log("Created container.", { containerName: containerName });
    }
};

/**
 * Releases a lease on a blob.
 * @param {string} containerName - The name of the container.
 * @param {string} blobName - The name of the blob.
 * @param {string} leaseIdentifier - The lease identifier to release.
 * @returns {Promise<void>}
 */
const releaseLease = async (containerName, blobName, leaseIdentifier) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const blobClient = containerClient.getBlobClient(blobName);
    const leaseClient = blobClient.getBlobLeaseClient(leaseIdentifier);
    await leaseClient.releaseLease();
};

/**
 * Uploads content to a blob, creating or overwriting it.
 * @param {string} containerName - The name of the container.
 * @param {string} blobName - The name of the blob.
 * @param {object} content - The object to serialize and upload.
 * @returns {Promise<string>} The new ETag of the uploaded blob.
 */
const uploadBlob = async (containerName, blobName, content) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    const serializedContent = JSON.stringify(content);
    const uploadResponse = await blockBlobClient.upload(
        serializedContent,
        serializedContent.length,
        { blobHTTPHeaders: { blobContentType: BLOB_CONTENT_TYPE } }
    );
    const result = uploadResponse.etag;
    return result;
};

/**
 * Uploads content to a blob using a lease, creating or overwriting it.
 * @param {string} containerName - The name of the container.
 * @param {string} blobName - The name of the blob.
 * @param {object} content - The object to serialize and upload.
 * @param {string} leaseIdentifier - The lease identifier to use.
 * @returns {Promise<string>} The new ETag of the uploaded blob.
 */
const uploadBlobWithLease = async (containerName, blobName, content, leaseIdentifier) => {
    const serviceClient = getBlobServiceClient();
    const containerClient = serviceClient.getContainerClient(containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(blobName);
    const serializedContent = JSON.stringify(content);
    const uploadResponse = await blockBlobClient.upload(
        serializedContent,
        serializedContent.length,
        {
            blobHTTPHeaders: { blobContentType: BLOB_CONTENT_TYPE },
            conditions: { leaseId: leaseIdentifier },
        }
    );
    const result = uploadResponse.etag;
    return result;
};

/**
 * Converts a readable stream to a string.
 * @param {NodeJS.ReadableStream} readableStream - The stream to read.
 * @returns {Promise<string>} The stream content as a string.
 */
const streamToString = (readableStream) => {
    const result = new Promise((resolve, reject) => {
        /** @type {Array<Buffer>} */
        const chunks = [];
        readableStream.on("data", (data) => {
            const chunk = data instanceof Buffer ? data : Buffer.from(data);
            chunks.push(chunk);
        });
        readableStream.on("end", () => {
            const concatenated = Buffer.concat(chunks).toString("utf8");
            resolve(concatenated);
        });
        readableStream.on("error", reject);
    });
    return result;
};

module.exports = {
    acquireLease,
    checkETag,
    deleteBlob,
    downloadBlob,
    ensureContainerExists,
    releaseLease,
    uploadBlob,
    uploadBlobWithLease,
};
