// scripts/deploy.js
// Deployment script for NullifierRegistry on World Chain Sepolia
//
// Usage:
//   npx hardhat run scripts/deploy.js --network worldchain_sepolia
//   npx hardhat run scripts/deploy.js --network sepolia

const hre = require("hardhat");

async function main() {
    const [deployer] = await hre.ethers.getSigners();
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("  SubsidioSeguro – NullifierRegistry Deployment");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(`  Deployer:  ${deployer.address}`);
    console.log(`  Network:   ${hre.network.name}`);
    console.log(
        `  Balance:   ${hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address))} ETH`
    );
    console.log("");

    // ─── Configuration ──────────────────────────────────────────────────

    // World ID Router addresses (official):
    // World Chain Mainnet:  0x17B354dD2595411ff79041f930e491A4Df39A278
    // World Chain Sepolia:  0x57f928158C3EE7CDad1e4D8642503c4D0201f611
    const WORLD_ID_ROUTER =
        process.env.WORLD_ID_ROUTER ||
        "0x57f928158C3EE7CDad1e4D8642503c4D0201f611"; // Sepolia default

    const DEFAULT_TTL_DAYS = parseInt(process.env.DEFAULT_TTL_DAYS || "365");
    const RELAYER_RESTRICTED = true;

    console.log(`  World ID Router:     ${WORLD_ID_ROUTER}`);
    console.log(`  Default TTL:         ${DEFAULT_TTL_DAYS} days`);
    console.log(`  Relayer restricted:  ${RELAYER_RESTRICTED}`);
    console.log("");

    // ─── Deploy ─────────────────────────────────────────────────────────

    console.log("⏳ Deploying NullifierRegistry...");
    const NullifierRegistry = await hre.ethers.getContractFactory(
        "NullifierRegistry"
    );
    const registry = await NullifierRegistry.deploy(
        WORLD_ID_ROUTER,
        DEFAULT_TTL_DAYS,
        RELAYER_RESTRICTED
    );

    await registry.waitForDeployment();
    const registryAddress = await registry.getAddress();

    console.log(`✅ NullifierRegistry deployed at: ${registryAddress}`);
    console.log("");

    // ─── Role Summary ──────────────────────────────────────────────────

    console.log("📋 Roles assigned to deployer:");
    console.log(`   ADMIN_ROLE:   ✅ ${deployer.address}`);
    console.log(`   PAUSER_ROLE:  ✅ ${deployer.address}`);
    console.log(`   RELAYER_ROLE: ✅ ${deployer.address}`);
    console.log("");

    // ─── Production: Transfer roles to multisig ─────────────────────────
    //
    // Uncomment and configure for production deployment:
    //
    // const MULTISIG_ADDRESS = "0xYOUR_GNOSIS_SAFE_ADDRESS";
    // const ADMIN_ROLE = await registry.ADMIN_ROLE();
    // const PAUSER_ROLE = await registry.PAUSER_ROLE();
    // const RELAYER_ROLE = await registry.RELAYER_ROLE();
    // const DEFAULT_ADMIN_ROLE = await registry.DEFAULT_ADMIN_ROLE();
    //
    // // Grant roles to multisig
    // await registry.grantRole(ADMIN_ROLE, MULTISIG_ADDRESS);
    // await registry.grantRole(PAUSER_ROLE, MULTISIG_ADDRESS);
    // await registry.grantRole(DEFAULT_ADMIN_ROLE, MULTISIG_ADDRESS);
    //
    // // Revoke deployer roles
    // await registry.revokeRole(ADMIN_ROLE, deployer.address);
    // await registry.revokeRole(PAUSER_ROLE, deployer.address);
    // await registry.revokeRole(DEFAULT_ADMIN_ROLE, deployer.address);
    //
    // console.log(`🔐 Roles transferred to multisig: ${MULTISIG_ADDRESS}`);
    //

    // ─── Verification ──────────────────────────────────────────────────

    if (
        hre.network.name !== "hardhat" &&
        hre.network.name !== "localhost"
    ) {
        console.log("⏳ Waiting 30s for block confirmations before verification...");
        await new Promise((resolve) => setTimeout(resolve, 30000));

        try {
            await hre.run("verify:verify", {
                address: registryAddress,
                constructorArguments: [
                    WORLD_ID_ROUTER,
                    DEFAULT_TTL_DAYS,
                    RELAYER_RESTRICTED,
                ],
            });
            console.log("✅ Contract verified on block explorer!");
        } catch (error) {
            console.log("⚠️  Verification failed (may already be verified):");
            console.log(`   ${error.message}`);
        }
    }

    console.log("");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("  Deployment complete!");
    console.log(`  Contract: ${registryAddress}`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    });
