const path = require("node:path");

const dotenv = require(path.resolve(__dirname, "../../server/node_modules/dotenv"));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const { after, before, describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
    acquireLease,
    checkETag,
    deleteBlob,
    downloadBlob,
    ensureContainerExists,
    releaseLease,
    uploadBlob,
    uploadBlobWithLease,
} = require("../../server/lib/storage-client.js");

const TEST_CONTAINER_NAME = "storage-client-test";
const TEST_BLOB_NAME_DOWNLOAD = "test-download-blob";
const TEST_BLOB_NAME_ETAG = "test-etag-blob";
const TEST_BLOB_NAME_LEASE = "test-lease-blob";
const TEST_BLOB_NAME_LEASE_UPLOAD = "test-lease-upload-blob";
const TEST_BLOB_NAME_UPLOAD = "test-upload-blob";
const TEST_CONTENT_ORIGINAL = { name: "original", value: 42 };
const TEST_CONTENT_UPDATED = { name: "updated", value: 99 };

describe("storage-client", () => {

    before(async () => {
        await ensureContainerExists(TEST_CONTAINER_NAME);
    });

    after(async () => {
        await deleteBlobQuietly(TEST_BLOB_NAME_DOWNLOAD);
        await deleteBlobQuietly(TEST_BLOB_NAME_ETAG);
        await deleteBlobQuietly(TEST_BLOB_NAME_LEASE);
        await deleteBlobQuietly(TEST_BLOB_NAME_LEASE_UPLOAD);
        await deleteBlobQuietly(TEST_BLOB_NAME_UPLOAD);
    });

    describe("uploadBlob and downloadBlob", () => {
        it("should upload and download content that round-trips correctly", async () => {
            await uploadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_DOWNLOAD, TEST_CONTENT_ORIGINAL);
            const result = await downloadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_DOWNLOAD);

            assert.deepStrictEqual(result.content, TEST_CONTENT_ORIGINAL);
            assert.ok(result.etag);
        });

        it("should overwrite existing content on re-upload", async () => {
            await uploadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_UPLOAD, TEST_CONTENT_ORIGINAL);
            await uploadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_UPLOAD, TEST_CONTENT_UPDATED);
            const result = await downloadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_UPLOAD);

            assert.deepStrictEqual(result.content, TEST_CONTENT_UPDATED);
        });
    });

    describe("uploadBlob ETag behavior", () => {
        it("should return a different ETag after re-uploading", async () => {
            const firstETag = await uploadBlob(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_ETAG, TEST_CONTENT_ORIGINAL
            );
            const secondETag = await uploadBlob(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_ETAG, TEST_CONTENT_UPDATED
            );

            assert.ok(firstETag);
            assert.ok(secondETag);
            assert.notEqual(firstETag, secondETag);
        });
    });

    describe("checkETag", () => {
        it("should return true for a current ETag", async () => {
            const etag = await uploadBlob(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_ETAG, TEST_CONTENT_ORIGINAL
            );
            const result = await checkETag(TEST_CONTAINER_NAME, TEST_BLOB_NAME_ETAG, etag);

            assert.equal(result, true);
        });

        it("should return false for a stale ETag", async () => {
            const staleETag = await uploadBlob(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_ETAG, TEST_CONTENT_ORIGINAL
            );
            await uploadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_ETAG, TEST_CONTENT_UPDATED);
            const result = await checkETag(TEST_CONTAINER_NAME, TEST_BLOB_NAME_ETAG, staleETag);

            assert.equal(result, false);
        });
    });

    describe("acquireLease and releaseLease", () => {
        it("should acquire a lease and return a lease identifier", async () => {
            await uploadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE, TEST_CONTENT_ORIGINAL);
            const leaseIdentifier = await acquireLease(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE);

            assert.ok(leaseIdentifier);
            assert.equal(typeof leaseIdentifier, "string");

            await releaseLease(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE, leaseIdentifier);
        });

        it("should reject a second lease acquisition while the first is held", async () => {
            await uploadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE, TEST_CONTENT_ORIGINAL);
            const leaseIdentifier = await acquireLease(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE);

            await assert.rejects(
                async () => {
                    await acquireLease(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE);
                }
            );

            await releaseLease(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE, leaseIdentifier);
        });

        it("should allow a new lease after the previous lease is released", async () => {
            await uploadBlob(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE, TEST_CONTENT_ORIGINAL);
            const firstLeaseIdentifier = await acquireLease(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE
            );
            await releaseLease(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE, firstLeaseIdentifier);

            const secondLeaseIdentifier = await acquireLease(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE
            );
            assert.ok(secondLeaseIdentifier);

            await releaseLease(TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE, secondLeaseIdentifier);
        });
    });

    describe("uploadBlobWithLease", () => {
        it("should upload content when a valid lease is held", async () => {
            await uploadBlob(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE_UPLOAD, TEST_CONTENT_ORIGINAL
            );
            const leaseIdentifier = await acquireLease(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE_UPLOAD
            );
            const newETag = await uploadBlobWithLease(
                TEST_CONTAINER_NAME,
                TEST_BLOB_NAME_LEASE_UPLOAD,
                TEST_CONTENT_UPDATED,
                leaseIdentifier
            );

            assert.ok(newETag);

            await releaseLease(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE_UPLOAD, leaseIdentifier
            );

            const downloaded = await downloadBlob(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE_UPLOAD
            );
            assert.deepStrictEqual(downloaded.content, TEST_CONTENT_UPDATED);
        });

        it("should reject upload without lease when blob is leased", async () => {
            await uploadBlob(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE_UPLOAD, TEST_CONTENT_ORIGINAL
            );
            const leaseIdentifier = await acquireLease(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE_UPLOAD
            );

            await assert.rejects(
                async () => {
                    await uploadBlob(
                        TEST_CONTAINER_NAME,
                        TEST_BLOB_NAME_LEASE_UPLOAD,
                        TEST_CONTENT_UPDATED
                    );
                }
            );

            await releaseLease(
                TEST_CONTAINER_NAME, TEST_BLOB_NAME_LEASE_UPLOAD, leaseIdentifier
            );
        });
    });

    describe("deleteBlob", () => {
        it("should delete an existing blob", async () => {
            const deletionTestBlobName = "test-deletion-blob";
            await uploadBlob(
                TEST_CONTAINER_NAME, deletionTestBlobName, TEST_CONTENT_ORIGINAL
            );
            await deleteBlob(TEST_CONTAINER_NAME, deletionTestBlobName);

            await assert.rejects(
                async () => {
                    await downloadBlob(TEST_CONTAINER_NAME, deletionTestBlobName);
                }
            );
        });
    });
});

/**
 * Deletes a blob, suppressing errors if it does not exist.
 * @param {string} blobName - The name of the blob to delete.
 * @returns {Promise<void>}
 */
const deleteBlobQuietly = async (blobName) => {
    try {
        await deleteBlob(TEST_CONTAINER_NAME, blobName);
    } catch (error) {
        // Blob may not exist; ignore cleanup errors.
    }
};
