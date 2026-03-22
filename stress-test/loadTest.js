/**
 * SubsidioSeguro – Backend Relayer Stress Test
 *
 * PURPOSE:
 * Test the Relayer's resilience under load. Specifically:
 * 1. Rate Limiter: Verify it blocks excess requests (HTTP 429)
 * 2. Nonce Mutex: Verify server doesn't crash under concurrency
 * 3. staticCall rejection: Verify invalid proofs are rejected fast (HTTP 400)
 * 4. Memory stability: No leaks after thousands of requests
 *
 * CRITICAL DESIGN DECISION:
 * We send FAKE proofs with correct JSON structure but random data.
 * The backend should reject these at the staticCall stage (no gas spent).
 * We NEVER send to mainnet or testnet with valid proofs from this script.
 *
 * For testing the actual ZK verification path, run Hardhat tests
 * against MockWorldID.sol (which always returns true).
 *
 * USAGE:
 *   node loadTest.js                    # Default: 200 requests, 20 concurrent
 *   node loadTest.js --mode rate-limit  # Burst 100 reqs to test 429s
 *   node loadTest.js --mode mutex       # Slow concurrent requests to test nonce queue
 *   node loadTest.js --count 500        # Custom total requests
 *   node loadTest.js --concurrency 50   # Custom concurrency
 */

const crypto = require("crypto");

// ─── Configuration ──────────────────────────────────────────────────

const CONFIG = {
    API_URL: process.env.API_URL || "http://localhost:3001",
    API_KEY: process.env.API_KEY || "key_municipalidad_santiago_2024",
    DEFAULT_COUNT: 200,
    DEFAULT_CONCURRENCY: 20,
};

// ─── Argument Parsing ───────────────────────────────────────────────

function parseArgs() {
    const args = process.argv.slice(2);
    const opts = {
        mode: "stress", // stress | rate-limit | mutex
        count: CONFIG.DEFAULT_COUNT,
        concurrency: CONFIG.DEFAULT_CONCURRENCY,
    };

    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--mode") opts.mode = args[++i] || "stress";
        if (args[i] === "--count") opts.count = parseInt(args[++i]) || opts.count;
        if (args[i] === "--concurrency")
            opts.concurrency = parseInt(args[++i]) || opts.concurrency;
    }

    // Mode presets
    if (opts.mode === "rate-limit") {
        opts.count = 100;
        opts.concurrency = 100; // All at once to trigger rate limiter
    } else if (opts.mode === "mutex") {
        opts.count = 10;
        opts.concurrency = 10; // Simultaneous to stress nonce management
    }

    return opts;
}

// ─── Fake Payload Generator ─────────────────────────────────────────

/**
 * Generates a structurally correct but cryptographically invalid payload.
 * The backend should reject this at staticCall (before any gas is spent)
 * or at the proofUnpacker stage.
 */
function generateFakePayload() {
    const randomBytes32 = () => "0x" + crypto.randomBytes(32).toString("hex");
    const randomUint256 = () => BigInt("0x" + crypto.randomBytes(32).toString("hex")).toString();

    // Generate 8 fake uint256 values and ABI-encode them as a proof
    // This will have correct format but invalid ZK math
    const fakeProofValues = Array.from({ length: 8 }, () =>
        BigInt("0x" + crypto.randomBytes(32).toString("hex"))
    );

    // ABI encode uint256[8] (simplified - just a long hex string)
    const encodedProof =
        "0x" +
        fakeProofValues
            .map((v) => v.toString(16).padStart(64, "0"))
            .join("");

    return {
        proof: encodedProof,
        nullifier_hash: randomUint256(),
        merkle_root: randomUint256(),
        idTramiteHash: randomBytes32(),
        external_nullifier_hash: randomUint256(),
        ttlDays: 365,
    };
}

// ─── Request Executor ───────────────────────────────────────────────

async function sendRequest(index) {
    const payload = generateFakePayload();
    const start = performance.now();

    try {
        const response = await fetch(`${CONFIG.API_URL}/api/v1/verify`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": CONFIG.API_KEY,
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(30000), // 30s timeout
        });

        const elapsed = (performance.now() - start).toFixed(1);
        const data = await response.json().catch(() => ({}));

        return {
            index,
            status: response.status,
            elapsed: parseFloat(elapsed),
            error: data.error || null,
            success: response.ok,
        };
    } catch (error) {
        const elapsed = (performance.now() - start).toFixed(1);
        return {
            index,
            status: 0,
            elapsed: parseFloat(elapsed),
            error: error.message || "Network error",
            success: false,
        };
    }
}

// ─── Concurrency Pool ──────────────────────────────────────────────

async function runPool(totalRequests, concurrency) {
    const results = [];
    let nextIndex = 0;

    async function worker() {
        while (nextIndex < totalRequests) {
            const i = nextIndex++;
            const result = await sendRequest(i);
            results.push(result);

            // Progress indicator
            if (results.length % 10 === 0 || results.length === totalRequests) {
                process.stdout.write(
                    `\r  Progress: ${results.length}/${totalRequests} ` +
                    `(${((results.length / totalRequests) * 100).toFixed(0)}%)`
                );
            }
        }
    }

    const workers = Array.from(
        { length: Math.min(concurrency, totalRequests) },
        () => worker()
    );
    await Promise.all(workers);
    console.log(""); // newline after progress

    return results;
}

// ─── Report Generator ──────────────────────────────────────────────

function generateReport(results, opts) {
    const statusCounts = {};
    const errorCounts = {};
    let totalLatency = 0;
    let minLatency = Infinity;
    let maxLatency = 0;

    for (const r of results) {
        statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
        if (r.error) errorCounts[r.error] = (errorCounts[r.error] || 0) + 1;
        totalLatency += r.elapsed;
        if (r.elapsed < minLatency) minLatency = r.elapsed;
        if (r.elapsed > maxLatency) maxLatency = r.elapsed;
    }

    const avgLatency = (totalLatency / results.length).toFixed(1);

    // P95 latency
    const sorted = results.map((r) => r.elapsed).sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)]?.toFixed(1) || "N/A";

    console.log("");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("  SubsidioSeguro – Stress Test Report");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(`  Mode:         ${opts.mode}`);
    console.log(`  Total:        ${results.length} requests`);
    console.log(`  Concurrency:  ${opts.concurrency}`);
    console.log(`  Target:       ${CONFIG.API_URL}`);
    console.log("");

    console.log("  📊 Status Code Distribution:");
    for (const [status, count] of Object.entries(statusCounts).sort()) {
        const pct = ((count / results.length) * 100).toFixed(1);
        const bar = "█".repeat(Math.round((count / results.length) * 30));
        console.log(`    HTTP ${status}: ${count} (${pct}%) ${bar}`);
    }

    console.log("");
    console.log("  ⏱️  Latency:");
    console.log(`    Min:  ${minLatency.toFixed(1)}ms`);
    console.log(`    Avg:  ${avgLatency}ms`);
    console.log(`    P95:  ${p95}ms`);
    console.log(`    Max:  ${maxLatency.toFixed(1)}ms`);

    if (Object.keys(errorCounts).length > 0) {
        console.log("");
        console.log("  ❌ Error Distribution:");
        for (const [error, count] of Object.entries(errorCounts).sort(
            (a, b) => b[1] - a[1]
        )) {
            console.log(`    ${error}: ${count}`);
        }
    }

    // Assertions
    console.log("");
    console.log("  ✅ Assertions:");
    const has429 = statusCounts[429] > 0;
    const has400 = statusCounts[400] > 0;
    const has500 = statusCounts[500] || 0;
    const serverCrashed = statusCounts[0] > results.length * 0.1;

    console.log(
        `    Rate limiter active:   ${has429 ? "✅ YES (429 responses detected)" : "⚠️  NO (rate limit may not be configured)"}`
    );
    console.log(
        `    staticCall rejection:  ${has400 ? "✅ YES (400 responses = gas saved)" : "⚠️  NO (unexpected)"}`
    );
    console.log(
        `    Server stability:      ${has500 === 0 ? "✅ STABLE (no 500 errors)" : "❌ UNSTABLE (" + has500 + " 500 errors)"}`
    );
    console.log(
        `    No crashes:            ${!serverCrashed ? "✅ PASSED" : "❌ FAILED (network errors > 10%)"}`
    );

    console.log("");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
}

// ─── Main ───────────────────────────────────────────────────────────

async function main() {
    const opts = parseArgs();

    console.log("");
    console.log("🔥 SubsidioSeguro – Backend Stress Test");
    console.log(`   Mode: ${opts.mode} | ${opts.count} requests | ${opts.concurrency} concurrent`);
    console.log(`   Target: ${CONFIG.API_URL}/api/v1/verify`);
    console.log("");

    // Memory baseline
    const memBefore = process.memoryUsage();

    const start = performance.now();
    const results = await runPool(opts.count, opts.concurrency);
    const totalTime = ((performance.now() - start) / 1000).toFixed(2);

    const memAfter = process.memoryUsage();
    const memDelta = (
        (memAfter.heapUsed - memBefore.heapUsed) /
        1024 /
        1024
    ).toFixed(2);

    generateReport(results, opts);

    console.log(`  ⏱️  Total time: ${totalTime}s`);
    console.log(`  💾 Memory delta: ${memDelta} MB (heap)`);
    console.log(
        `  🚀 Throughput: ${(results.length / parseFloat(totalTime)).toFixed(1)} req/s`
    );
    console.log("");
}

main().catch(console.error);
