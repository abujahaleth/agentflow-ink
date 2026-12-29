// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../interfaces/IERC20.sol";
import { IDEXRouter } from "../interfaces/IDeFiProtocols.sol";

/// @title MockDEXRouter
/// @notice Deterministic DEX router simulator for testing AgentDeFiExecutor swaps & slippage protection.
contract MockDEXRouter is IDEXRouter {
    /// @notice Exchange rate scaled by 1e18: amountOut = (amountIn * rate[tokenIn][tokenOut]) / 1e18
    mapping(address => mapping(address => uint256)) public rates;

    error PairNotConfigured(address tokenIn, address tokenOut);
    error InsufficientOutputAmount(uint256 amountOut, uint256 amountOutMin);
    error ExpiredDeadline();

    function setRate(address tokenIn, address tokenOut, uint256 rate1e18) external {
        rates[tokenIn][tokenOut] = rate1e18;
    }

    function getAmountsOut(
        uint256 amountIn,
        address[] calldata path
    ) public view override returns (uint256[] memory amounts) {
        require(path.length >= 2, "MockDEX: invalid path");
        amounts = new uint256[](path.length);
        amounts[0] = amountIn;
        for (uint256 i = 0; i < path.length - 1; ++i) {
            uint256 rate = rates[path[i]][path[i + 1]];
            if (rate == 0) revert PairNotConfigured(path[i], path[i + 1]);
            amounts[i + 1] = (amounts[i] * rate) / 1e18;
        }
    }

    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external override returns (uint256[] memory amounts) {
        if (block.timestamp > deadline) revert ExpiredDeadline();

        amounts = getAmountsOut(amountIn, path);
        uint256 finalOut = amounts[amounts.length - 1];
        if (finalOut < amountOutMin) revert InsufficientOutputAmount(finalOut, amountOutMin);

        require(IERC20(path[0]).transferFrom(msg.sender, address(this), amountIn), "MockDEX: transferIn failed");
        require(IERC20(path[path.length - 1]).transfer(to, finalOut), "MockDEX: transferOut failed");
    }
}
