import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-chai-matchers";
import "@nomicfoundation/hardhat-network-helpers";
import "@nomicfoundation/hardhat-verify";
import * as dotenv from "dotenv";

dotenv.config();

const DEPLOYER_PRIVATE_KEY =
  process.env.DEPLOYER_PRIVATE_KEY && process.env.DEPLOYER_PRIVATE_KEY.startsWith("0x")
    ? [process.env.DEPLOYER_PRIVATE_KEY]
    : [];

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: {
      evmVersion: "cancun",
      viaIR: true,
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhat: {
      chainId: 31337,
    },
    inkSepolia: {
      url: process.env.INK_SEPOLIA_RPC_URL || "https://rpc-qnd-sepolia.inkonchain.com",
      chainId: 763373,
      accounts: DEPLOYER_PRIVATE_KEY,
    },
    inkMainnet: {
      url: process.env.INK_MAINNET_RPC_URL || "https://rpc-qnd.inkonchain.com",
      chainId: 57073,
      accounts: DEPLOYER_PRIVATE_KEY,
    },
  },
  etherscan: {
    apiKey: {
      inkSepolia: process.env.INK_EXPLORER_API_KEY || "blockscout-no-key-needed",
      inkMainnet: process.env.INK_EXPLORER_API_KEY || "blockscout-no-key-needed",
    },
    customChains: [
      {
        network: "inkSepolia",
        chainId: 763373,
        urls: {
          apiURL: "https://explorer-sepolia.inkonchain.com/api",
          browserURL: "https://explorer-sepolia.inkonchain.com",
        },
      },
      {
        network: "inkMainnet",
        chainId: 57073,
        urls: {
          apiURL: "https://explorer.inkonchain.com/api",
          browserURL: "https://explorer.inkonchain.com",
        },
      },
    ],
  },
  sourcify: {
    enabled: false,
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
  mocha: {
    timeout: 60000,
  },
};

export default config;
