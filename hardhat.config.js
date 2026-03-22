require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const PRIVATE_KEY = process.env.PRIVATE_KEY || "0x" + "0".repeat(64);
const WORLD_CHAIN_SEPOLIA_RPC = process.env.WORLD_CHAIN_SEPOLIA_RPC_URL || process.env.WORLD_CHAIN_SEPOLIA_RPC || "https://worldchain-sepolia.g.alchemy.com/public";
const SEPOLIA_RPC = process.env.SEPOLIA_RPC || "https://rpc.sepolia.org";
const ETHERSCAN_API_KEY = process.env.WORLDSCAN_API_KEY || process.env.ETHERSCAN_API_KEY || "";

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
    solidity: {
        version: "0.8.24",
        settings: {
            optimizer: {
                enabled: true,
                runs: 200,
            },
        },
    },
    networks: {
        hardhat: {
            // Default local network for testing
        },
        worldchain_sepolia: {
            url: WORLD_CHAIN_SEPOLIA_RPC,
            accounts: PRIVATE_KEY !== "0x" + "0".repeat(64) ? [PRIVATE_KEY] : [],
            chainId: 4801, // World Chain Sepolia chain ID
        },
        sepolia: {
            url: SEPOLIA_RPC,
            accounts: PRIVATE_KEY !== "0x" + "0".repeat(64) ? [PRIVATE_KEY] : [],
            chainId: 11155111,
        },
    },
    etherscan: {
        apiKey: {
            worldchain_sepolia: ETHERSCAN_API_KEY,
            sepolia: ETHERSCAN_API_KEY,
        },
        customChains: [
            {
                network: "worldchain_sepolia",
                chainId: 4801,
                urls: {
                    apiURL: "https://sepolia.worldscan.org/api",
                    browserURL: "https://sepolia.worldscan.org",
                },
            },
        ],
    },
};
