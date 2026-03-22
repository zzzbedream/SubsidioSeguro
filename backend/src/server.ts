/**
 * SubsidioSeguro – Backend Relayer API (TypeScript)
 *
 * Express server acting as B2B2G gateway between
 * municipalities and NullifierRegistry on World Chain.
 *
 * Flow:
 *   Municipality backend → POST /api/v1/verify
 *     → API Key auth (server-to-server)
 *     → Rate limiter (anti gas-exhaustion)
 *     → Validate + unpack proof
 *     → staticCall simulation (save gas)
 *     → Submit tx (contract verifies ZK ON-CHAIN)
 *     → Persist audit log (Prisma/PostgreSQL)
 *     → Return { txHash, compositeKey }
 *
 * ZERO-LOGS: never log IP, User-Agent, device info.
 */

import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { apiKeyAuth } from "./middleware/apiKeyAuth";
import { apiRateLimiter } from "./middleware/rateLimiter";
import {
    verifySubsidio,
    checkNullifier,
    getAuditLogs,
    healthCheck,
} from "./controllers/verifyController";

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Global Middleware ──────────────────────────────────────────────

app.use(helmet());

app.use(
    cors({
        origin:
            process.env.NODE_ENV === "production"
                ? (process.env.ALLOWED_ORIGINS || "").split(",")
                : "*",
        methods: ["GET", "POST"],
        allowedHeaders: ["Content-Type", "x-api-key"],
    })
);

app.use(express.json({ limit: "10kb" }));

// ─── Zero-Logs: strip identifying headers ──────────────────────────
app.use((req, _res, next) => {
    delete req.headers["x-forwarded-for"];
    delete req.headers["x-real-ip"];
    next();
});

// ─── Routes ─────────────────────────────────────────────────────────

// Public (monitoring)
app.get("/api/v1/health", healthCheck);

// Protected (B2B2G)
app.post("/api/v1/verify", apiKeyAuth, apiRateLimiter, verifySubsidio);
app.get("/api/v1/check/:compositeKey", apiKeyAuth, apiRateLimiter, checkNullifier);
app.get("/api/v1/audit/:apiKeyId", apiKeyAuth, apiRateLimiter, getAuditLogs);

// 404
app.use((_req, res) => {
    res.status(404).json({ success: false, error: "NOT_FOUND" });
});

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(`[Server] Unhandled: ${err.message}`);
    res.status(500).json({ success: false, error: "INTERNAL_ERROR" });
});

// ─── Start ──────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log("");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("  SubsidioSeguro – Backend Relayer API (TS)");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(`  Port:    ${PORT}`);
    console.log(`  Env:     ${process.env.NODE_ENV || "development"}`);
    console.log(`  Verify:  POST /api/v1/verify`);
    console.log(`  Check:   GET  /api/v1/check/:compositeKey`);
    console.log(`  Audit:   GET  /api/v1/audit/:apiKeyId`);
    console.log(`  Health:  GET  /api/v1/health`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("");
});

export default app;
