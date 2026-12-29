// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../interfaces/IERC20.sol";
import { IRevenueVault } from "../interfaces/IDeFiProtocols.sol";

/// @title AgentFlowRevenueVault
/// @notice Centralized protocol revenue collector and splitter for all AgentFlow modules
///         (AgentDeFiExecutor, LiquidityGasExecutor, InkPaymasterAdapter).
/// @dev Accepts ERC-20 and native ETH revenue, tracks per-source and per-token metrics,
///      and distributes accumulated balances deterministically across configured recipients
///      (e.g., Protocol Treasury, Paymaster Gas Reserve, Operations).
contract AgentFlowRevenueVault is IRevenueVault {
    uint256 public constant BPS_DENOMINATOR = 10_000;

    struct SplitRecipient {
        address recipient;
        uint16 shareBps; // Sum of all shareBps MUST equal 10_000 (100%)
    }

    address public owner;
    uint256 private _locked;

    SplitRecipient[] private _splits;
    mapping(address source => bool) public authorizedSources;

    /// @notice Cumulative lifetime revenue tracked per token (address(0) = native ETH)
    mapping(address token => uint256) public totalRevenueByToken;

    /// @notice Cumulative lifetime revenue attributed to each source module per token
    mapping(address source => mapping(address token => uint256)) public revenueBySource;

    /// @notice Cumulative lifetime revenue already distributed per token
    mapping(address token => uint256) public totalDistributedByToken;

    error UnauthorizedOwner(address caller);
    error UnauthorizedSource(address caller);
    error ReentrancyBlocked();
    error InvalidSplitConfig();
    error InvalidRecipient();
    error NothingToDistribute(address token);
    error TransferFailed();

    event SourceAuthorized(address indexed source, bool authorized);
    event SplitsUpdated(uint256 recipientCount);
    event RevenueRecorded(address indexed source, address indexed token, uint256 amount);
    event RevenueDistributed(address indexed token, uint256 totalAmount);
    event SplitPayout(address indexed token, address indexed recipient, uint256 amount);
    event EmergencyWithdraw(address indexed token, address indexed to, uint256 amount);

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedOwner(msg.sender);
        _;
    }

    modifier nonReentrant() {
        if (_locked == 1) revert ReentrancyBlocked();
        _locked = 1;
        _;
        _locked = 0;
    }

    constructor(SplitRecipient[] memory initialSplits) {
        owner = msg.sender;
        _setSplits(initialSplits);
    }

    // -------------------------------------------------------------------------
    // Admin Configuration (Owner Only)
    // -------------------------------------------------------------------------

    function setAuthorizedSource(address source, bool authorized) external onlyOwner {
        if (source == address(0)) revert InvalidRecipient();
        authorizedSources[source] = authorized;
        emit SourceAuthorized(source, authorized);
    }

    function setSplits(SplitRecipient[] calldata newSplits) external onlyOwner {
        _setSplits(newSplits);
    }

    function getSplits() external view returns (SplitRecipient[] memory) {
        return _splits;
    }

    // -------------------------------------------------------------------------
    // Revenue Accounting
    // -------------------------------------------------------------------------

    /// @notice Called by authorized AgentFlow modules immediately after transferring fee tokens
    ///         (or sending ETH) to this vault for transparent per-module analytics.
    function recordRevenue(address token, uint256 amount) external override {
        if (!authorizedSources[msg.sender] && msg.sender != owner) {
            revert UnauthorizedSource(msg.sender);
        }
        if (amount == 0) return;

        totalRevenueByToken[token] += amount;
        revenueBySource[msg.sender][token] += amount;
        emit RevenueRecorded(msg.sender, token, amount);
    }

    /// @notice Distributes the entire current vault balance of `token` (ERC-20 or address(0) ETH)
    ///         according to configured `SplitRecipient[]` shares.
    /// @dev Automatically accounts for any direct transfers (e.g., from LiquidityGasExecutor or
    ///      InkPaymasterAdapter `withdrawFees()`) that were not explicitly recorded via `recordRevenue`.
    function distribute(address token) external onlyOwner nonReentrant returns (uint256 balance) {
        balance = token == address(0) ? address(this).balance : IERC20(token).balanceOf(address(this));
        if (balance == 0) revert NothingToDistribute(token);

        // Sync totalRevenueByToken if unrecorded direct deposits arrived
        uint256 trackedUndistributed = totalRevenueByToken[token] > totalDistributedByToken[token]
            ? totalRevenueByToken[token] - totalDistributedByToken[token]
            : 0;
        if (balance > trackedUndistributed) {
            uint256 directDelta = balance - trackedUndistributed;
            totalRevenueByToken[token] += directDelta;
            emit RevenueRecorded(address(this), token, directDelta);
        }

        totalDistributedByToken[token] += balance;

        uint256 len = _splits.length;
        uint256 sentSoFar = 0;

        for (uint256 i = 0; i < len; ++i) {
            address recipient = _splits[i].recipient;
            // Assign any rounding dust to the final recipient so 100% distributes cleanly
            uint256 share = (i == len - 1)
                ? (balance - sentSoFar)
                : (balance * _splits[i].shareBps) / BPS_DENOMINATOR;

            if (share > 0) {
                sentSoFar += share;
                _transferOut(token, recipient, share);
                emit SplitPayout(token, recipient, share);
            }
        }

        emit RevenueDistributed(token, balance);
    }

    /// @notice Emergency/manual single-destination withdrawal by owner.
    function withdrawTo(address token, address to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0)) revert InvalidRecipient();
        if (amount == 0) revert NothingToDistribute(token);

        totalDistributedByToken[token] += amount;
        _transferOut(token, to, amount);
        emit EmergencyWithdraw(token, to, amount);
    }

    function pendingBalance(address token) external view returns (uint256) {
        return token == address(0) ? address(this).balance : IERC20(token).balanceOf(address(this));
    }

    receive() external payable {
        if (msg.value > 0) {
            totalRevenueByToken[address(0)] += msg.value;
            revenueBySource[msg.sender][address(0)] += msg.value;
            emit RevenueRecorded(msg.sender, address(0), msg.value);
        }
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _setSplits(SplitRecipient[] memory splits) private {
        if (splits.length == 0 || splits.length > 10) revert InvalidSplitConfig();
        delete _splits;

        uint256 totalBps = 0;
        for (uint256 i = 0; i < splits.length; ++i) {
            if (splits[i].recipient == address(0) || splits[i].shareBps == 0) {
                revert InvalidSplitConfig();
            }
            totalBps += splits[i].shareBps;
            _splits.push(splits[i]);
        }

        if (totalBps != BPS_DENOMINATOR) revert InvalidSplitConfig();
        emit SplitsUpdated(splits.length);
    }

    function _transferOut(address token, address to, uint256 amount) private {
        if (token == address(0)) {
            (bool ok, ) = payable(to).call{ value: amount }("");
            if (!ok) revert TransferFailed();
        } else {
            bool ok = IERC20(token).transfer(to, amount);
            if (!ok) revert TransferFailed();
        }
    }
}
