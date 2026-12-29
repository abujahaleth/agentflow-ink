// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../interfaces/IERC20.sol";
import { IYieldVault } from "../interfaces/IDeFiProtocols.sol";

/// @title MockYieldVault
/// @notice Minimal ERC-4626-style yield vault simulator for testing AgentDeFiExecutor yield deposits.
contract MockYieldVault is IYieldVault {
    address public immutable override asset;
    uint256 public totalShares;
    mapping(address => uint256) public override balanceOf;

    constructor(address asset_) {
        asset = asset_;
    }

    function totalAssets() public view returns (uint256) {
        return IERC20(asset).balanceOf(address(this));
    }

    function convertToShares(uint256 assets) public view returns (uint256) {
        uint256 supply = totalShares;
        uint256 pool = totalAssets();
        if (supply == 0 || pool == 0) return assets;
        return (assets * supply) / pool;
    }

    function convertToAssets(uint256 shares) public view override returns (uint256) {
        uint256 supply = totalShares;
        if (supply == 0) return shares;
        return (shares * totalAssets()) / supply;
    }

    function deposit(uint256 assets, address receiver) external override returns (uint256 shares) {
        require(assets > 0, "MockVault: zero assets");
        shares = convertToShares(assets);
        require(IERC20(asset).transferFrom(msg.sender, address(this), assets), "MockVault: transferFrom failed");
        totalShares += shares;
        balanceOf[receiver] += shares;
    }

    function withdraw(
        uint256 assets,
        address receiver,
        address owner
    ) external override returns (uint256 shares) {
        require(msg.sender == owner, "MockVault: unauthorized");
        uint256 supply = totalShares;
        uint256 pool = totalAssets();
        shares = (assets * supply + pool - 1) / pool; // round up
        require(balanceOf[owner] >= shares, "MockVault: insufficient shares");

        balanceOf[owner] -= shares;
        totalShares -= shares;
        require(IERC20(asset).transfer(receiver, assets), "MockVault: transfer failed");
    }
}
