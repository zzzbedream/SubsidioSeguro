/**
 * Rate Limiter Middleware
 *
 * Protects the Relayer wallet from gas exhaustion attacks.
 * Rate limits per API Key to give each B2B client its own bucket.
 */

import rateLimit from "express-rate-limit";

export const apiRateLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "60000"),
    max: parseInt(process.env.RATE_LIMIT_MAX || "30"),
    standardHeaders: true,
    legacyHeaders: false,

    // Key by API key first, then IP as fallback
    keyGenerator: (req) => {
        return (req.headers["x-api-key"] as string) || req.ip || "unknown";
    },

    handler: (_req, res) => {
        res.status(429).json({
            success: false,
            error: "RATE_LIMIT_EXCEEDED",
            message: "Too many verification requests. Please retry later.",
            retryAfterMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "60000"),
        });
    },
});
