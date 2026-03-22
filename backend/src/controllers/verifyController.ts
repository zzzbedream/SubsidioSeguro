/**
 * VerifyController – POST /api/v1/verify
 *
 * Orchestrates:
 * 1. Validate + sanitize JSON payload
 * 2. Unpack proof from SDK format → uint256[8]
 * 3. staticCall simulation (catch invalid proofs, save gas)
 * 4. Submit real tx via RelayerService
 * 5. Persist anonymous audit log (Prisma → PostgreSQL)
 * 6. Return { txHash, compositeKey }
 *
 * ZERO-LOGS POLICY (SERNAC / Ley 19.628):
 * - NEVER log: IP, User-Agent, device info, session tokens
 * - ONLY persist: nullifierHash, txHash, compositeKey, timestamps
 */

import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { getRelayerService, TxParams } from "../services/relayerService";
import { unpackProof } from "../services/proofUnpacker";

const prisma = new PrismaClient();

const BYTES32_REGEX = /^0x[0-9a-fA-F]{64}$/;

/**
 * Validates the incoming request body.
 */
function validatePayload(body: any): { valid: true } | { valid: false; error: string; message: string } {
    const { proof, nullifier_hash, merkle_root, idTramiteHash } = body || {};

    if (!proof || typeof proof !== "string") {
        return { valid: false, error: "MISSING_FIELD", message: "proof (hex string) is required" };
    }
    if (!nullifier_hash || typeof nullifier_hash !== "string") {
        return { valid: false, error: "MISSING_FIELD", message: "nullifier_hash is required" };
    }
    if (!merkle_root || typeof merkle_root !== "string") {
        return { valid: false, error: "MISSING_FIELD", message: "merkle_root is required" };
    }
    if (!idTramiteHash || typeof idTramiteHash !== "string") {
        return { valid: false, error: "MISSING_FIELD", message: "idTramiteHash (bytes32) is required" };
    }
    if (!BYTES32_REGEX.test(idTramiteHash)) {
        return { valid: false, error: "INVALID_FORMAT", message: "idTramiteHash must be 0x + 64 hex chars" };
    }

    return { valid: true };
}

/**
 * POST /api/v1/verify
 *
 * Receives World ID proof from B2B client backend,
 * submits to NullifierRegistry for ON-CHAIN ZK verification.
 */
export async function verifySubsidio(req: Request, res: Response): Promise<void> {
    try {
        // 1. Validate
        const validation = validatePayload(req.body);
        if (!validation.valid) {
            res.status(400).json({ success: false, error: validation.error, message: validation.message });
            return;
        }

        const {
            proof: proofHex,
            nullifier_hash,
            merkle_root,
            idTramiteHash,
            external_nullifier_hash,
            ttlDays,
        } = req.body;

        // 2. Unpack proof (SDK hex → BigInt[8])
        let proofArray: bigint[];
        try {
            proofArray = unpackProof(proofHex);
        } catch (error: any) {
            res.status(400).json({ success: false, error: "INVALID_PROOF_FORMAT", message: error.message });
            return;
        }

        // 3. Convert numeric strings → BigInt
        let root: bigint, nullHash: bigint, extNullHash: bigint;
        try {
            root = BigInt(merkle_root);
            nullHash = BigInt(nullifier_hash);
            extNullHash = external_nullifier_hash ? BigInt(external_nullifier_hash) : 0n;
        } catch {
            res.status(400).json({
                success: false,
                error: "INVALID_NUMBER",
                message: "merkle_root and nullifier_hash must be valid numeric strings",
            });
            return;
        }

        // 4. Build tx params
        const txParams: TxParams = {
            signal: idTramiteHash,
            root,
            nullifierHash: nullHash,
            externalNullifierHash: extNullHash,
            proof: proofArray,
            ttlDays: ttlDays || 0,
        };

        const relayer = getRelayerService();

        // 5. Simulate (staticCall) — catches invalid proofs WITHOUT gas cost
        try {
            await relayer.simulateTransaction(txParams);
        } catch (error: any) {
            console.warn(`[Verify] Simulation rejected: ${error.message}`);
            res.status(400).json({ success: false, error: "SIMULATION_FAILED", message: error.message });
            return;
        }

        // 6. Submit real transaction — contract verifies ZK proof ON-CHAIN
        const result = await relayer.submitTransaction(txParams);

        // 7. Persist anonymous audit log (SERNAC compliant — no PII)
        try {
            await prisma.auditLog.create({
                data: {
                    txHash: result.txHash,
                    compositeKey: result.compositeKey,
                    nullifierHash: nullifier_hash,
                    idTramiteHash,
                    gasUsed: result.gasUsed,
                    blockNumber: result.blockNumber,
                    apiKeyId: req.apiKeyId || "unknown",
                },
            });
        } catch (dbError: any) {
            // DB failure should not break the API — tx is already on-chain
            console.error(`[Verify] Audit log DB error: ${dbError.message}`);
        }

        // ZERO-LOGS: only anonymous identifiers
        console.log(
            `[Verify] ✅ compositeKey=${result.compositeKey} tx=${result.txHash} gas=${result.gasUsed}`
        );

        // 8. Respond
        res.status(200).json({
            success: true,
            data: {
                txHash: result.txHash,
                compositeKey: result.compositeKey,
                blockNumber: result.blockNumber,
                gasUsed: result.gasUsed,
            },
        });
    } catch (error: any) {
        console.error(`[Verify] ❌ Unexpected: ${error.message}`);
        res.status(500).json({
            success: false,
            error: "INTERNAL_ERROR",
            message: process.env.NODE_ENV === "development" ? error.message : "Unexpected error",
        });
    }
}

/**
 * GET /api/v1/audit/:apiKeyId
 *
 * Returns non-sensitive audit records for a specific B2B client.
 * Used by municipal dashboards for transparency reporting.
 */
export async function getAuditLogs(req: Request, res: Response): Promise<void> {
    try {
        const { apiKeyId } = req.params;
        const page = parseInt(req.query.page as string) || 1;
        const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);

        const logs = await prisma.auditLog.findMany({
            where: { apiKeyId: { startsWith: apiKeyId } },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
            select: {
                txHash: true,
                compositeKey: true,
                idTramiteHash: true,
                blockNumber: true,
                gasUsed: true,
                createdAt: true,
                // NEVER return nullifierHash to external clients
            },
        });

        const total = await prisma.auditLog.count({
            where: { apiKeyId: { startsWith: apiKeyId } },
        });

        res.status(200).json({
            success: true,
            data: { logs, total, page, limit },
        });
    } catch (error: any) {
        console.error(`[Audit] ❌ Error: ${error.message}`);
        res.status(500).json({ success: false, error: "INTERNAL_ERROR" });
    }
}

/**
 * GET /api/v1/check/:compositeKey
 *
 * Checks if a nullifier is currently valid (read-only, zero gas).
 */
export async function checkNullifier(req: Request, res: Response): Promise<void> {
    try {
        const { compositeKey } = req.params;

        if (!BYTES32_REGEX.test(compositeKey)) {
            res.status(400).json({ success: false, error: "INVALID_FORMAT", message: "Invalid bytes32" });
            return;
        }

        const relayer = getRelayerService();
        const isValid = await relayer.isNullifierValid(compositeKey);

        res.status(200).json({ success: true, data: { compositeKey, isValid } });
    } catch (error: any) {
        res.status(500).json({ success: false, error: "INTERNAL_ERROR" });
    }
}

/**
 * GET /api/v1/health
 *
 * Health check + Relayer wallet balance monitoring.
 */
export async function healthCheck(_req: Request, res: Response): Promise<void> {
    try {
        const relayer = getRelayerService();
        const balance = await relayer.getRelayerBalance();
        const low = parseFloat(balance) < 0.01;

        res.status(200).json({
            success: true,
            data: {
                status: low ? "WARNING" : "OK",
                relayerBalance: `${balance} ETH`,
                warning: low ? "Fund the Relayer wallet immediately." : undefined,
                timestamp: new Date().toISOString(),
            },
        });
    } catch {
        res.status(503).json({ success: false, error: "SERVICE_UNAVAILABLE" });
    }
}
