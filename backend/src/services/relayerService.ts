/**
 * RelayerService – Blockchain Transaction Manager (TypeScript)
 *
 * Core responsibilities:
 * 1. Wallet/signer management with RELAYER private key
 * 2. Sequential nonce management via p-queue (prevents collisions)
 * 3. staticCall simulation before real tx (saves gas on invalid proofs)
 * 4. Transaction submission and receipt tracking
 *
 * ARCHITECTURE NOTE:
 * This service does NOT verify ZK proofs. The contract does that ON-CHAIN
 * via IWorldID.verifyProof(). This service only:
 *   - Unpacks the proof data
 *   - Simulates to save gas (staticCall)
 *   - Submits the tx and lets the blockchain do the math
 */

import { ethers, Contract, Wallet, JsonRpcProvider } from "ethers";
import PQueue from "p-queue";

// ─── ABI (only functions we call) ────────────────────────────────────
const REGISTRY_ABI = [
    "function registerAndVerify(bytes32 signal, uint256 root, uint256 nullifierHash, uint256 externalNullifierHash, uint256[8] calldata proof, uint256 ttlDays) external",
    "function isNullifierValid(bytes32 compositeKey) external view returns (bool)",
    "function computeCompositeKey(uint256 nullifierHash, bytes32 signal) external pure returns (bytes32)",
    "function relayerRestricted() external view returns (bool)",
    "function defaultTTLSeconds() external view returns (uint256)",
];

export interface TxParams {
    signal: string; // bytes32 idTramiteHash
    root: bigint;
    nullifierHash: bigint;
    externalNullifierHash: bigint;
    proof: bigint[];
    ttlDays: number;
}

export interface TxResult {
    txHash: string;
    compositeKey: string;
    gasUsed: string;
    blockNumber: number;
}

export class RelayerService {
    private provider: JsonRpcProvider;
    private wallet: Wallet;
    private registry: Contract;
    private txQueue: PQueue;

    constructor() {
        const rpcUrl = process.env.RPC_URL;
        if (!rpcUrl) throw new Error("RPC_URL is required");

        this.provider = new JsonRpcProvider(rpcUrl);

        const privateKey = process.env.RELAYER_PRIVATE_KEY;
        if (!privateKey) throw new Error("RELAYER_PRIVATE_KEY is required");

        this.wallet = new Wallet(privateKey, this.provider);

        const registryAddress = process.env.NULLIFIER_REGISTRY_ADDRESS;
        if (!registryAddress)
            throw new Error("NULLIFIER_REGISTRY_ADDRESS is required");

        this.registry = new Contract(registryAddress, REGISTRY_ABI, this.wallet);

        // p-queue with concurrency=1 ensures sequential nonce management.
        // Each tx waits for the previous one to be submitted before building the next.
        this.txQueue = new PQueue({ concurrency: 1 });

        console.log("[RelayerService] Initialized");
        console.log(
            `  Wallet: ${this.wallet.address.slice(0, 10)}...${this.wallet.address.slice(-6)}`
        );
        console.log(`  Registry: ${registryAddress.slice(0, 10)}...`);
    }

    /**
     * Simulates the registerAndVerify call WITHOUT spending gas.
     * If this reverts, the real tx would also revert → reject early.
     *
     * This is the KEY defense against gas exhaustion attacks:
     * invalid proofs get rejected here, costing 0 gas.
     */
    async simulateTransaction(params: TxParams): Promise<void> {
        try {
            await this.registry.registerAndVerify.staticCall(
                params.signal,
                params.root,
                params.nullifierHash,
                params.externalNullifierHash,
                params.proof,
                params.ttlDays
            );
        } catch (error: any) {
            const reason = this.decodeRevertReason(error);
            throw new Error(`Simulation failed: ${reason}`);
        }
    }

    /**
     * Submits the registerAndVerify transaction to World Chain.
     * Uses p-queue (concurrency=1) to serialize nonce assignment.
     */
    async submitTransaction(params: TxParams): Promise<TxResult> {
        return this.txQueue.add(async () => {
            const nonce = await this.provider.getTransactionCount(
                this.wallet.address,
                "pending"
            );

            console.log(`[RelayerService] Sending tx with nonce ${nonce}...`);

            const tx = await this.registry.registerAndVerify(
                params.signal,
                params.root,
                params.nullifierHash,
                params.externalNullifierHash,
                params.proof,
                params.ttlDays,
                { nonce }
            );

            console.log(`[RelayerService] Tx submitted: ${tx.hash}`);

            const receipt = await tx.wait(1);

            const compositeKey = await this.registry.computeCompositeKey(
                params.nullifierHash,
                params.signal
            );

            console.log(
                `[RelayerService] ✅ Confirmed block=${receipt.blockNumber} gas=${receipt.gasUsed}`
            );

            return {
                txHash: receipt.hash,
                compositeKey,
                gasUsed: receipt.gasUsed.toString(),
                blockNumber: receipt.blockNumber,
            };
        }) as Promise<TxResult>;
    }

    /**
     * Read-only: checks if a nullifier is currently valid.
     */
    async isNullifierValid(compositeKey: string): Promise<boolean> {
        return this.registry.isNullifierValid(compositeKey);
    }

    /**
     * Returns Relayer wallet balance for monitoring.
     */
    async getRelayerBalance(): Promise<string> {
        const balance = await this.provider.getBalance(this.wallet.address);
        return ethers.formatEther(balance);
    }

    private decodeRevertReason(error: any): string {
        if (error.reason) return error.reason;
        if (error.revert)
            return `${error.revert.name}(${error.revert.args?.join(", ") || ""})`;
        if (error.shortMessage) return error.shortMessage;
        return error.message || "Unknown error";
    }
}

// Singleton
let instance: RelayerService | null = null;

export function getRelayerService(): RelayerService {
    if (!instance) {
        instance = new RelayerService();
    }
    return instance;
}
