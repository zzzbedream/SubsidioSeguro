const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("NullifierRegistry", function () {
    // ─── Fixtures ────────────────────────────────────────────────────────

    let registry;
    let mockWorldID;
    let deployer, relayer, admin, pauser, stranger;

    // Test constants
    const DEFAULT_TTL_DAYS = 365;
    const RELAYER_RESTRICTED = true;

    // Simulated World ID proof data
    const SIGNAL = ethers.keccak256(ethers.toUtf8Bytes("tramite-subsidio-001"));
    const SIGNAL_2 = ethers.keccak256(ethers.toUtf8Bytes("tramite-subsidio-002"));
    const ROOT = 12345n;
    const NULLIFIER_HASH = 67890n;
    const NULLIFIER_HASH_2 = 11111n;
    const EXTERNAL_NULLIFIER_HASH = 99999n;
    const DUMMY_PROOF = [1n, 2n, 3n, 4n, 5n, 6n, 7n, 8n];

    // Roles
    const ADMIN_ROLE = ethers.keccak256(ethers.toUtf8Bytes("ADMIN_ROLE"));
    const PAUSER_ROLE = ethers.keccak256(ethers.toUtf8Bytes("PAUSER_ROLE"));
    const RELAYER_ROLE = ethers.keccak256(ethers.toUtf8Bytes("RELAYER_ROLE"));

    beforeEach(async function () {
        [deployer, relayer, admin, pauser, stranger] = await ethers.getSigners();

        // Deploy MockWorldID
        const MockWorldID = await ethers.getContractFactory("MockWorldID");
        mockWorldID = await MockWorldID.deploy();

        // Deploy NullifierRegistry
        const NullifierRegistry = await ethers.getContractFactory(
            "NullifierRegistry"
        );
        registry = await NullifierRegistry.deploy(
            await mockWorldID.getAddress(),
            DEFAULT_TTL_DAYS,
            RELAYER_RESTRICTED
        );

        // Grant RELAYER_ROLE to relayer
        await registry.grantRole(RELAYER_ROLE, relayer.address);
    });

    // Helper to compute composite key
    function computeCompositeKey(nullifierHash, signal) {
        return ethers.keccak256(
            ethers.solidityPacked(["uint256", "bytes32"], [nullifierHash, signal])
        );
    }

    // ─── Test 1: Deploy & Roles ──────────────────────────────────────────

    describe("Deployment & Roles", function () {
        it("should assign ADMIN_ROLE, PAUSER_ROLE, and RELAYER_ROLE to deployer", async function () {
            expect(await registry.hasRole(ADMIN_ROLE, deployer.address)).to.be.true;
            expect(await registry.hasRole(PAUSER_ROLE, deployer.address)).to.be.true;
            expect(await registry.hasRole(RELAYER_ROLE, deployer.address)).to.be.true;
        });

        it("should set the correct World ID Router address", async function () {
            expect(await registry.worldIdRouter()).to.equal(
                await mockWorldID.getAddress()
            );
        });

        it("should set the correct default TTL", async function () {
            const expectedSeconds = BigInt(DEFAULT_TTL_DAYS) * 86400n;
            expect(await registry.defaultTTLSeconds()).to.equal(expectedSeconds);
        });

        it("should set relayerRestricted to true", async function () {
            expect(await registry.relayerRestricted()).to.be.true;
        });
    });

    // ─── Test 2: Register Happy Path ─────────────────────────────────────

    describe("Registration (happy path)", function () {
        it("should register a nullifier and mark it as valid", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            const compositeKey = computeCompositeKey(NULLIFIER_HASH, SIGNAL);
            expect(await registry.isNullifierValid(compositeKey)).to.be.true;
        });

        it("should return the correct expiration timestamp", async function () {
            const tx = await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            const receipt = await tx.wait();
            const block = await ethers.provider.getBlock(receipt.blockNumber);

            const compositeKey = computeCompositeKey(NULLIFIER_HASH, SIGNAL);
            const expiration = await registry.getExpiration(compositeKey);
            const expectedExpiry =
                BigInt(block.timestamp) + BigInt(DEFAULT_TTL_DAYS) * 86400n;
            expect(expiration).to.equal(expectedExpiry);
        });
    });

    // ─── Test 3: Duplicate Revert ────────────────────────────────────────

    describe("Duplicate prevention", function () {
        it("should revert when registering the same compositeKey while active", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            await expect(
                registry
                    .connect(relayer)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            ).to.be.revertedWithCustomError(registry, "NullifierAlreadyActive");
        });
    });

    // ─── Test 4: Different Signal OK ─────────────────────────────────────

    describe("Different signal (trámite)", function () {
        it("should allow same nullifierHash with different signal", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            // Different signal (different trámite) = different composite key
            await expect(
                registry
                    .connect(relayer)
                    .registerAndVerify(
                        SIGNAL_2,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            ).to.not.be.reverted;

            const key1 = computeCompositeKey(NULLIFIER_HASH, SIGNAL);
            const key2 = computeCompositeKey(NULLIFIER_HASH, SIGNAL_2);
            expect(await registry.isNullifierValid(key1)).to.be.true;
            expect(await registry.isNullifierValid(key2)).to.be.true;
        });
    });

    // ─── Test 5: ZK Rejection ───────────────────────────────────────────

    describe("ZK proof rejection", function () {
        it("should revert when World ID proof is invalid", async function () {
            await mockWorldID.setShouldRevert(true);

            await expect(
                registry
                    .connect(relayer)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            ).to.be.revertedWithCustomError(mockWorldID, "MockProofRejected");
        });
    });

    // ─── Test 6: Relayer Restriction ─────────────────────────────────────

    describe("Relayer restriction", function () {
        it("should revert when non-relayer calls registerAndVerify while restricted", async function () {
            await expect(
                registry
                    .connect(stranger)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            ).to.be.revertedWithCustomError(registry, "OnlyRelayerAllowed");
        });
    });

    // ─── Test 7: Open Mode ──────────────────────────────────────────────

    describe("Open mode (relayer unrestricted)", function () {
        it("should allow anyone to call registerAndVerify when relayerRestricted = false", async function () {
            await registry.setRelayerRestricted(false);

            await expect(
                registry
                    .connect(stranger)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            ).to.not.be.reverted;
        });
    });

    // ─── Test 8: TTL Expiration ──────────────────────────────────────────

    describe("TTL expiration", function () {
        it("should return false after TTL expires", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            const compositeKey = computeCompositeKey(NULLIFIER_HASH, SIGNAL);
            expect(await registry.isNullifierValid(compositeKey)).to.be.true;

            // Advance time beyond TTL
            await time.increase(DEFAULT_TTL_DAYS * 86400 + 1);

            expect(await registry.isNullifierValid(compositeKey)).to.be.false;
        });
    });

    // ─── Test 9: Re-register After Expiry ────────────────────────────────

    describe("Re-registration after TTL expiry", function () {
        it("should allow re-registration after TTL expires", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    1 // 1 day TTL for fast test
                );

            const compositeKey = computeCompositeKey(NULLIFIER_HASH, SIGNAL);

            // Advance past TTL
            await time.increase(86401);
            expect(await registry.isNullifierValid(compositeKey)).to.be.false;

            // Re-register should succeed
            await expect(
                registry
                    .connect(relayer)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        1
                    )
            ).to.not.be.reverted;

            expect(await registry.isNullifierValid(compositeKey)).to.be.true;
        });
    });

    // ─── Test 10: Pause / Unpause ────────────────────────────────────────

    describe("Pause and unpause", function () {
        it("should prevent registration when paused", async function () {
            await registry.pause();

            await expect(
                registry
                    .connect(relayer)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            ).to.be.revertedWithCustomError(registry, "EnforcedPause");
        });

        it("should allow registration after unpause", async function () {
            await registry.pause();
            await registry.unpause();

            await expect(
                registry
                    .connect(relayer)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            ).to.not.be.reverted;
        });
    });

    // ─── Test 11: Revocation ─────────────────────────────────────────────

    describe("Revocation", function () {
        it("should revoke an active nullifier and mark as invalid", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            const compositeKey = computeCompositeKey(NULLIFIER_HASH, SIGNAL);
            expect(await registry.isNullifierValid(compositeKey)).to.be.true;

            await registry.revokeNullifier(NULLIFIER_HASH, SIGNAL);
            expect(await registry.isNullifierValid(compositeKey)).to.be.false;
            expect(await registry.getExpiration(compositeKey)).to.equal(0);
        });

        it("should revert when revoking a non-active nullifier", async function () {
            await expect(
                registry.revokeNullifier(NULLIFIER_HASH, SIGNAL)
            ).to.be.revertedWithCustomError(registry, "NullifierNotActive");
        });
    });

    // ─── Test 12: Access Control ─────────────────────────────────────────

    describe("Access control", function () {
        it("should prevent non-admin from revoking", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            await expect(
                registry.connect(stranger).revokeNullifier(NULLIFIER_HASH, SIGNAL)
            ).to.be.revertedWithCustomError(
                registry,
                "AccessControlUnauthorizedAccount"
            );
        });

        it("should prevent non-pauser from pausing", async function () {
            await expect(
                registry.connect(stranger).pause()
            ).to.be.revertedWithCustomError(
                registry,
                "AccessControlUnauthorizedAccount"
            );
        });

        it("should prevent non-pauser from unpausing", async function () {
            await registry.pause();

            await expect(
                registry.connect(stranger).unpause()
            ).to.be.revertedWithCustomError(
                registry,
                "AccessControlUnauthorizedAccount"
            );
        });

        it("should prevent non-admin from changing TTL", async function () {
            await expect(
                registry.connect(stranger).setDefaultTTLDays(30)
            ).to.be.revertedWithCustomError(
                registry,
                "AccessControlUnauthorizedAccount"
            );
        });

        it("should prevent non-admin from toggling relayer restriction", async function () {
            await expect(
                registry.connect(stranger).setRelayerRestricted(false)
            ).to.be.revertedWithCustomError(
                registry,
                "AccessControlUnauthorizedAccount"
            );
        });
    });

    // ─── Test 13: Events ────────────────────────────────────────────────

    describe("Events", function () {
        it("should emit NullifierRegistered with correct args", async function () {
            const compositeKey = computeCompositeKey(NULLIFIER_HASH, SIGNAL);

            await expect(
                registry
                    .connect(relayer)
                    .registerAndVerify(
                        SIGNAL,
                        ROOT,
                        NULLIFIER_HASH,
                        EXTERNAL_NULLIFIER_HASH,
                        DUMMY_PROOF,
                        0
                    )
            )
                .to.emit(registry, "NullifierRegistered")
                .withArgs(
                    compositeKey,
                    NULLIFIER_HASH,
                    SIGNAL,
                    (expiresAt) => expiresAt > 0n, // dynamic timestamp
                    relayer.address
                );
        });

        it("should emit NullifierRevoked with correct args", async function () {
            await registry
                .connect(relayer)
                .registerAndVerify(
                    SIGNAL,
                    ROOT,
                    NULLIFIER_HASH,
                    EXTERNAL_NULLIFIER_HASH,
                    DUMMY_PROOF,
                    0
                );

            const compositeKey = computeCompositeKey(NULLIFIER_HASH, SIGNAL);

            await expect(registry.revokeNullifier(NULLIFIER_HASH, SIGNAL))
                .to.emit(registry, "NullifierRevoked")
                .withArgs(compositeKey);
        });

        it("should emit DefaultTTLUpdated when TTL is changed", async function () {
            const newTTLDays = 180;
            const expectedSeconds = BigInt(newTTLDays) * 86400n;

            await expect(registry.setDefaultTTLDays(newTTLDays))
                .to.emit(registry, "DefaultTTLUpdated")
                .withArgs(expectedSeconds);
        });

        it("should emit RelayerRestrictionUpdated when toggled", async function () {
            await expect(registry.setRelayerRestricted(false))
                .to.emit(registry, "RelayerRestrictionUpdated")
                .withArgs(false);
        });
    });

    // ─── Bonus: computeCompositeKey helper ──────────────────────────────

    describe("computeCompositeKey helper", function () {
        it("should match off-chain computation", async function () {
            const onChain = await registry.computeCompositeKey(
                NULLIFIER_HASH,
                SIGNAL
            );
            const offChain = computeCompositeKey(NULLIFIER_HASH, SIGNAL);
            expect(onChain).to.equal(offChain);
        });
    });
});
