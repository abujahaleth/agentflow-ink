// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC7802, ISuperchainTokenBridge } from "../interfaces/IERC7802.sol";

/// @title MockSuperchainTokenBridge
/// @notice Simulates OP Stack's SuperchainTokenBridge (0x4200000000000000000000000000000000000028)
///         for end-to-end local testing of SuperchainERC20 burn/mint & LiquidityGasExecutor.
contract MockSuperchainTokenBridge is ISuperchainTokenBridge {
    uint256 private _nonce;

    function sendERC20(
        address _token,
        address _to,
        uint256 _amount,
        uint256 _chainId
    ) external override returns (bytes32 msgHash_) {
        require(_to != address(0), "Bridge: zero recipient");
        IERC7802(_token).crosschainBurn(msg.sender, _amount);

        msgHash_ = keccak256(abi.encode(block.chainid, _chainId, _token, msg.sender, _to, _amount, _nonce++));
        emit SendERC20(_token, msg.sender, _to, _amount, _chainId);
    }

    function relayERC20(
        address _token,
        address _from,
        address _to,
        uint256 _amount
    ) external override {
        IERC7802(_token).crosschainMint(_to, _amount);
        emit RelayERC20(_token, _from, _to, _amount, block.chainid);
    }
}
