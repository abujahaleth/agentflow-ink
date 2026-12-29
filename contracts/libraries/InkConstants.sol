// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title InkConstants
/// @notice Canonical Ink L2 Mainnet (57073), Ink Sepolia (763373), OP Stack Superchain,
///         ERC-4337 EntryPoint, Ink Paymaster, and EIP-7702 addresses.
library InkConstants {
    // -------------------------------------------------------------------------
    // Chain IDs
    // -------------------------------------------------------------------------
    uint256 internal constant INK_MAINNET_CHAIN_ID = 57073;
    uint256 internal constant INK_SEPOLIA_CHAIN_ID = 763373;

    // -------------------------------------------------------------------------
    // ERC-4337 EntryPoints
    // -------------------------------------------------------------------------
    address internal constant ENTRYPOINT_V07 = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;
    address internal constant ENTRYPOINT_V08 = 0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108;

    // -------------------------------------------------------------------------
    // Ink Paymaster & EIP-7702 Canonical Contracts
    // -------------------------------------------------------------------------
    /// @notice Ink Public Paymaster (supports EntryPoint v0.7/v0.8 & stablecoin gas)
    address internal constant INK_PUBLIC_PAYMASTER = 0xFd1Ee688E0aC5905c28a0b99316E451beEc650d0;

    /// @notice Reference Simple7702 delegate contract on Ink
    address internal constant INK_SIMPLE_7702_DELEGATE = 0xe6Cae83BdE06E4c305530e199D7217f42808555B;

    // -------------------------------------------------------------------------
    // OP Stack Superchain Predeploys (identical on Ink Mainnet & Ink Sepolia)
    // -------------------------------------------------------------------------
    address internal constant WETH = 0x4200000000000000000000000000000000000006;
    address internal constant L2_TO_L2_CROSS_DOMAIN_MESSENGER = 0x4200000000000000000000000000000000000023;
    address internal constant SUPERCHAIN_TOKEN_BRIDGE = 0x4200000000000000000000000000000000000028;

    // -------------------------------------------------------------------------
    // Standard ERC-20 Selectors used across SmartSessions & SpendingLimitHook
    // -------------------------------------------------------------------------
    bytes4 internal constant SELECTOR_ERC20_TRANSFER = 0xa9059cbb; // transfer(address,uint256)
    bytes4 internal constant SELECTOR_ERC20_APPROVE = 0x095ea7b3; // approve(address,uint256)
    bytes4 internal constant SELECTOR_ERC20_TRANSFER_FROM = 0x23b872dd; // transferFrom(address,address,uint256)

    // -------------------------------------------------------------------------
    // Mainnet Bridged Stablecoin Reference
    // -------------------------------------------------------------------------
    address internal constant INK_MAINNET_USDC_E = 0xF1815bd50389c46847f0Bda824eC8da914045D14;

    function isInkNetwork(uint256 chainId) internal pure returns (bool) {
        return chainId == INK_MAINNET_CHAIN_ID || chainId == INK_SEPOLIA_CHAIN_ID;
    }
}
