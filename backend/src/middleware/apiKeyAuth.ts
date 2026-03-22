/**
 * API Key Authentication Middleware (B2B2G Model)
 *
 * Each municipality or consultora gets a unique API key.
 * Keys are sent in the `x-api-key` header — NEVER in the frontend.
 * This enforces server-to-server communication.
 */

import { Request, Response, NextFunction } from "express";

const VALID_API_KEYS = new Set(
    (process.env.API_KEYS || "").split(",").filter(Boolean)
);

// Extend Express Request to include apiKeyId
declare global {
    namespace Express {
        interface Request {
            apiKeyId?: string;
        }
    }
}

export function apiKeyAuth(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const apiKey = req.headers["x-api-key"] as string | undefined;

    if (!apiKey) {
        res.status(401).json({
            success: false,
            error: "MISSING_API_KEY",
            message: "x-api-key header is required",
        });
        return;
    }

    if (!VALID_API_KEYS.has(apiKey)) {
        res.status(403).json({
            success: false,
            error: "INVALID_API_KEY",
            message: "The provided API key is not authorized",
        });
        return;
    }

    // Truncated key for audit logs (never log the full key)
    req.apiKeyId = apiKey.substring(0, 12) + "...";
    next();
}
