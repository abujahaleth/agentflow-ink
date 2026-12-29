// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice ERC-165 interface detection
interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}

/// @notice ERC-7802 Crosschain Token Interface (OP Stack SuperchainERC20 standard)
interface IERC7802 is IERC165 {
    event CrosschainMint(address indexed to, uint256 amount, address indexed sender);
    event CrosschainBurn(address indexed from, uint256 amount, address indexed sender);

    function crosschainMint(address _to, uint256 _amount) external;
    function crosschainBurn(address _from, uint256 _amount) external;
}

/// @notice OP Stack SuperchainTokenBridge predeploy interface (0x4200000000000000000000000000000000000028)
interface ISuperchainTokenBridge {
    event SendERC20(
        address indexed token,
        address indexed from,
        address indexed to,
        uint256 amount,
        uint256 destination
    );

    event RelayERC20(
        address indexed token,
        address indexed from,
        address indexed to,
        uint256 amount,
        uint256 source
    );

    function sendERC20(
        address _token,
        address _to,
        uint256 _amount,
        uint256 _chainId
    ) external returns (bytes32 msgHash_);

    function relayERC20(
        address _token,
        address _from,
        address _to,
        uint256 _amount
    ) external;
}
