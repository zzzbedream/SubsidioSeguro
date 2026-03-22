/**
 * ProofUnpacker – World ID SDK → Solidity ABI-compatible format (TypeScript)
 *
 * Converts the hex-encoded proof from the World ID SDK into a
 * uint256[8] array acceptable by Solidity. Includes strict validation.
 */

import { ethers } from "ethers";

/**
 * Unpacks a World ID proof from ABI-encoded hex to a BigInt[8] array.
 */
export function unpackProof(proofHex: string): bigint[] {
    if (!proofHex || typeof proofHex !== "string") {
        throw new Error("ProofUnpacker: proof must be a non-empty hex string");
    }

    const normalized = proofHex.startsWith("0x") ? proofHex : `0x${proofHex}`;

    try {
        const abiCoder = ethers.AbiCoder.defaultAbiCoder();
        const decoded = abiCoder.decode(["uint256[8]"], normalized);
        const proofArray: bigint[] = decoded[0].map((v: any) => BigInt(v));

        if (proofArray.length !== 8) {
            throw new Error(
                `ProofUnpacker: expected 8 elements, got ${proofArray.length}`
            );
        }

        return proofArray;
    } catch (error: any) {
        if (error.message.startsWith("ProofUnpacker:")) throw error;
        throw new Error(`ProofUnpacker: failed to decode – ${error.message}`);
    }
}

/**
 * Validates all fields from a World ID SDK response.
 */
export function validateProofResponse(sdkResponse: {
    proof: string;
    merkle_root: string;
    nullifier_hash: string;
    verification_level?: string;
}): {
    proof: bigint[];
    root: bigint;
    nullifierHash: bigint;
} {
    const required = ["proof", "merkle_root", "nullifier_hash"] as const;
    for (const field of required) {
        if (!sdkResponse[field]) {
            throw new Error(`ProofUnpacker: missing required field '${field}'`);
        }
    }

    if (
        sdkResponse.verification_level &&
        sdkResponse.verification_level !== "orb"
    ) {
        console.warn(
            `ProofUnpacker: verification_level is '${sdkResponse.verification_level}', expected 'orb'`
        );
    }

    const proof = unpackProof(sdkResponse.proof);
    const root = BigInt(sdkResponse.merkle_root);
    const nullifierHash = BigInt(sdkResponse.nullifier_hash);

    const MAX_UINT256 = 2n ** 256n - 1n;
    if (root > MAX_UINT256 || root < 0n) {
        throw new Error("ProofUnpacker: merkle_root out of uint256 range");
    }
    if (nullifierHash > MAX_UINT256 || nullifierHash < 0n) {
        throw new Error("ProofUnpacker: nullifier_hash out of uint256 range");
    }

    return { proof, root, nullifierHash };
}
