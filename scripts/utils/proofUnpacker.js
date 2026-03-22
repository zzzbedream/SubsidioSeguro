/**
 * ProofUnpacker – World ID SDK Response → Solidity ABI-compatible format
 *
 * The World ID SDK (IDKit) returns proof data as a hex-encoded ABI-packed string.
 * Solidity expects `uint256[8] calldata proof`. This utility handles the conversion
 * with strict validation to avoid the common ABI decoding pitfalls.
 *
 * Usage (Node.js backend / Relayer):
 *
 *   const { unpackProof, validateProofResponse } = require('./utils/proofUnpacker');
 *
 *   // From World ID SDK response:
 *   const sdkResponse = {
 *     proof: "0x00a1b2c3....",         // ABI-encoded uint256[8]
 *     merkle_root: "0x1234...",         // Root hash
 *     nullifier_hash: "0x5678...",      // Nullifier
 *     verification_level: "orb"
 *   };
 *
 *   const { proof, root, nullifierHash } = validateProofResponse(sdkResponse);
 *   // proof = [BigInt, BigInt, ...] (8 elements)
 *   // Ready to pass to contract.registerAndVerify(...)
 */

const { ethers } = require("ethers");

/**
 * Unpacks a World ID proof from ABI-encoded hex to a uint256[8] array.
 *
 * @param {string} proofHex - The ABI-encoded proof hex string from the SDK.
 * @returns {BigInt[]} Array of 8 BigInt values ready for Solidity.
 * @throws {Error} If the proof format is invalid.
 */
function unpackProof(proofHex) {
    if (!proofHex || typeof proofHex !== "string") {
        throw new Error("ProofUnpacker: proof must be a non-empty hex string");
    }

    // Normalize hex prefix
    const normalized = proofHex.startsWith("0x") ? proofHex : `0x${proofHex}`;

    try {
        // ABI decode as uint256[8]
        const abiCoder = ethers.AbiCoder.defaultAbiCoder();
        const decoded = abiCoder.decode(["uint256[8]"], normalized);
        const proofArray = decoded[0];

        // Validate array length
        if (proofArray.length !== 8) {
            throw new Error(
                `ProofUnpacker: expected 8 elements, got ${proofArray.length}`
            );
        }

        // Convert to BigInt array
        return proofArray.map((v) => BigInt(v));
    } catch (error) {
        if (error.message.startsWith("ProofUnpacker:")) {
            throw error;
        }
        throw new Error(`ProofUnpacker: failed to decode proof – ${error.message}`);
    }
}

/**
 * Validates and extracts all fields from a World ID SDK response.
 *
 * @param {Object} sdkResponse - The raw response from the World ID SDK.
 * @param {string} sdkResponse.proof - ABI-encoded proof hex string.
 * @param {string} sdkResponse.merkle_root - Merkle root hex string.
 * @param {string} sdkResponse.nullifier_hash - Nullifier hash hex string.
 * @param {string} [sdkResponse.verification_level] - Should be "orb".
 * @returns {Object} Validated and decoded fields ready for contract call.
 * @throws {Error} If any required field is missing or malformed.
 */
function validateProofResponse(sdkResponse) {
    // Required fields check
    const required = ["proof", "merkle_root", "nullifier_hash"];
    for (const field of required) {
        if (!sdkResponse[field]) {
            throw new Error(`ProofUnpacker: missing required field '${field}'`);
        }
    }

    // Verification level check
    if (
        sdkResponse.verification_level &&
        sdkResponse.verification_level !== "orb"
    ) {
        console.warn(
            `ProofUnpacker: verification_level is '${sdkResponse.verification_level}', expected 'orb'. On-chain verification requires Orb level.`
        );
    }

    // Decode proof array
    const proof = unpackProof(sdkResponse.proof);

    // Decode root and nullifier as uint256
    const root = BigInt(sdkResponse.merkle_root);
    const nullifierHash = BigInt(sdkResponse.nullifier_hash);

    // Range validation (must fit in uint256)
    const MAX_UINT256 = 2n ** 256n - 1n;
    if (root > MAX_UINT256 || root < 0n) {
        throw new Error("ProofUnpacker: merkle_root out of uint256 range");
    }
    if (nullifierHash > MAX_UINT256 || nullifierHash < 0n) {
        throw new Error("ProofUnpacker: nullifier_hash out of uint256 range");
    }

    return {
        proof,
        root,
        nullifierHash,
        verificationLevel: sdkResponse.verification_level || "orb",
    };
}

module.exports = {
    unpackProof,
    validateProofResponse,
};
