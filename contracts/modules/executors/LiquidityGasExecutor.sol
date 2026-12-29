// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../../interfaces/IERC20.sol";
import { Execution, IERC7579Account } from "../../interfaces/IERC7579Account.sol";
import { IExecutor, MODULE_TYPE_EXECUTOR } from "../../interfaces/IERC7579Modules.sol";
import { ISuperchainTokenBridge } from "../../interfaces/IERC7802.sol";
import { ModeLib } from "../../libraries/ModeLib.sol";
import { ExecutionLib } from "../../libraries/ExecutionLib.sol";
import { InkConstants } from "../../libraries/InkConstants.sol";
import { IFeeTierManager } from "../../revenue/AgentFlowFeeTierManager.sol";

/// @title LiquidityGasExecutor
/// @notice ERC-7579 Type 2 Executor automating autonomous agent liquidity rebalancing,
///         SuperchainERC20 cross-chain bridging (via 0x4200...0028), and Ink Paymaster
///         stablecoin gas-token approvals — with built-in protocol fee collection.
/// @dev Every action executes via `IERC7579Account.executeFromExecutor()`, ensuring the account's
///      global `SpendingLimitHook` enforces all token spending limits & whitelists automatically.
contract LiquidityGasExecutor is IExecutor {
    uint16 public constant MAX_FEE_BPS = 500; // Maximum 5.00% protocol fee cap
    uint256 public constant BPS_DENOMINATOR = 10_000;

    struct ExecutorConfig {
        address operator;             // Authorized off-chain agent keeper / relayer
        address superchainBridge;     // Defaults to InkConstants.SUPERCHAIN_TOKEN_BRIDGE (0x4200...0028)
        address paymaster;            // Defaults to InkConstants.INK_PUBLIC_PAYMASTER
        uint256 maxSingleBridgeAmount;
    }

    address public owner;
    address public treasury;
    address public feeTierManager; // Optional shared volume-tiered fee manager
    uint16 public feeBps;

    uint8 private constant ACTION_LIQUIDITY = 2;

    mapping(address token => uint256) public accumulatedFees;
    mapping(address account => ExecutorConfig) private _configs;
    mapping(address account => bool) private _initialized;

    error NotInitialized(address account);
    error UnauthorizedOwner(address caller);
    error UnauthorizedOperator(address caller);
    error InvalidTreasury();
    error FeeTooHigh(uint16 attemptedBps, uint16 maxBps);
    error NoFeesToWithdraw(address token);
    error TokenTransferFailed();
    error ZeroAmount();
    error BridgeLimitExceeded(uint256 amount, uint256 maxAllowed);
    error SameChainBridgeNotAllowed(uint256 chainId);

    event TreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);
    event FeeTierManagerUpdated(address indexed previousManager, address indexed newManager);
    event FeeBpsUpdated(uint16 previousFeeBps, uint16 newFeeBps);
    event ProtocolFeeCollected(
        address indexed account,
        address indexed token,
        uint256 feeAmount,
        address indexed treasury
    );
    event FeesWithdrawn(address indexed treasury, address indexed token, uint256 amount);
    event ExecutorConfigured(
        address indexed account,
        address indexed operator,
        address superchainBridge,
        address paymaster,
        uint256 maxSingleBridgeAmount
    );
    event LiquidityRebalanced(
        address indexed account,
        address indexed token,
        address indexed destination,
        uint256 netAmount,
        uint256 feeAmount
    );
    event PaymasterGasApproved(
        address indexed account,
        address indexed gasToken,
        address indexed paymaster,
        uint256 amount
    );
    event SuperchainLiquidityBridged(
        address indexed account,
        address indexed token,
        address indexed recipient,
        uint256 netAmount,
        uint256 feeAmount,
        uint256 destinationChainId,
        bytes32 bridgeMsgHash
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedOwner(msg.sender);
        _;
    }

    modifier onlyAccountOrOperator(address account) {
        if (!_initialized[account]) revert NotInitialized(account);
        if (msg.sender != account && msg.sender != _configs[account].operator) {
            revert UnauthorizedOperator(msg.sender);
        }
        _;
    }

    constructor(address treasury_, uint16 feeBps_) {
        if (treasury_ == address(0)) revert InvalidTreasury();
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_, MAX_FEE_BPS);
        owner = msg.sender;
        treasury = treasury_;
        feeBps = feeBps_;
    }

    // -------------------------------------------------------------------------
    // Protocol Fee & Treasury Management (Owner Only)
    // -------------------------------------------------------------------------

    function setFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newFeeBps, MAX_FEE_BPS);
        uint16 prev = feeBps;
        feeBps = newFeeBps;
        emit FeeBpsUpdated(prev, newFeeBps);
    }

    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert InvalidTreasury();
        address prev = treasury;
        treasury = newTreasury;
        emit TreasuryUpdated(prev, newTreasury);
    }

    function setFeeTierManager(address newManager) external onlyOwner {
        emit FeeTierManagerUpdated(feeTierManager, newManager);
        feeTierManager = newManager;
    }

    function getEffectiveFeeBps(address account) public view returns (uint16) {
        if (feeTierManager != address(0)) {
            return IFeeTierManager(feeTierManager).getEffectiveFeeBps(account, ACTION_LIQUIDITY);
        }
        return feeBps;
    }

    function calculateFeeForAccount(
        address account,
        uint256 amount
    ) public view returns (uint256 feeAmount, uint256 netAmount) {
        uint256 effectiveBps = getEffectiveFeeBps(account);
        feeAmount = (amount * effectiveBps) / BPS_DENOMINATOR;
        netAmount = amount - feeAmount;
    }

    /// @notice Withdraws all accumulated protocol fees for `token` to `treasury`.
    function withdrawFees(address token) external onlyOwner {
        uint256 amount = accumulatedFees[token];
        if (amount == 0) revert NoFeesToWithdraw(token);

        accumulatedFees[token] = 0;
        bool ok = IERC20(token).transfer(treasury, amount);
        if (!ok) revert TokenTransferFailed();

        emit FeesWithdrawn(treasury, token, amount);
    }

    function calculateFee(uint256 amount) public view returns (uint256 feeAmount, uint256 netAmount) {
        feeAmount = (amount * feeBps) / BPS_DENOMINATOR;
        netAmount = amount - feeAmount;
    }

    // -------------------------------------------------------------------------
    // ERC-7579 Module Lifecycle
    // -------------------------------------------------------------------------

    function onInstall(bytes calldata data) external override {
        _initialized[msg.sender] = true;
        ExecutorConfig memory cfg;
        if (data.length > 0) {
            cfg = abi.decode(data, (ExecutorConfig));
        }
        if (cfg.superchainBridge == address(0)) {
            cfg.superchainBridge = InkConstants.SUPERCHAIN_TOKEN_BRIDGE;
        }
        if (cfg.paymaster == address(0)) {
            cfg.paymaster = InkConstants.INK_PUBLIC_PAYMASTER;
        }
        _configs[msg.sender] = cfg;

        emit ExecutorConfigured(
            msg.sender,
            cfg.operator,
            cfg.superchainBridge,
            cfg.paymaster,
            cfg.maxSingleBridgeAmount
        );
    }

    function onUninstall(bytes calldata) external override {
        delete _configs[msg.sender];
        _initialized[msg.sender] = false;
    }

    function isModuleType(uint256 moduleTypeId) external pure override returns (bool) {
        return moduleTypeId == MODULE_TYPE_EXECUTOR;
    }

    function isInitialized(address smartAccount) external view override returns (bool) {
        return _initialized[smartAccount];
    }

    function updateConfig(ExecutorConfig calldata cfg) external {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        ExecutorConfig memory resolved = cfg;
        if (resolved.superchainBridge == address(0)) {
            resolved.superchainBridge = InkConstants.SUPERCHAIN_TOKEN_BRIDGE;
        }
        if (resolved.paymaster == address(0)) {
            resolved.paymaster = InkConstants.INK_PUBLIC_PAYMASTER;
        }
        _configs[msg.sender] = resolved;
        emit ExecutorConfigured(
            msg.sender,
            resolved.operator,
            resolved.superchainBridge,
            resolved.paymaster,
            resolved.maxSingleBridgeAmount
        );
    }

    function getConfig(address account) external view returns (ExecutorConfig memory) {
        return _configs[account];
    }

    // -------------------------------------------------------------------------
    // Automated Liquidity & Gas Operations (with Automatic Protocol Fee)
    // -------------------------------------------------------------------------

    /// @notice Transfers ERC-20 liquidity from the Smart Account to a target vault/pool,
    ///         automatically deducting and accumulating the configured protocol fee.
    function rebalanceLiquidity(
        address account,
        address token,
        address destination,
        uint256 amount
    ) external onlyAccountOrOperator(account) {
        if (amount == 0) revert ZeroAmount();

        (uint256 feeAmount, uint256 netAmount) = calculateFeeForAccount(account, amount);

        if (feeAmount > 0) {
            Execution[] memory execs = new Execution[](2);
            execs[0] = Execution({
                target: token,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.transfer.selector, destination, netAmount)
            });
            execs[1] = Execution({
                target: token,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.transfer.selector, address(this), feeAmount)
            });
            IERC7579Account(account).executeFromExecutor(
                ModeLib.encodeSimpleBatch(),
                ExecutionLib.encodeBatch(execs)
            );
            accumulatedFees[token] += feeAmount;
            emit ProtocolFeeCollected(account, token, feeAmount, treasury);
        } else {
            bytes memory callData = abi.encodeWithSelector(IERC20.transfer.selector, destination, amount);
            bytes memory execData = ExecutionLib.encodeSingle(token, 0, callData);
            IERC7579Account(account).executeFromExecutor(ModeLib.encodeSimpleSingle(), execData);
        }

        if (feeTierManager != address(0)) {
            IFeeTierManager(feeTierManager).recordVolume(account, token, amount);
        }
        emit LiquidityRebalanced(account, token, destination, netAmount, feeAmount);
    }

    /// @notice Approves a stablecoin (e.g., USDC, USD₮0, USDG) to the configured Ink Paymaster
    ///         so the agent can pay L2 transaction gas without holding native ETH.
    function approvePaymasterGasToken(
        address account,
        address gasToken,
        uint256 amount
    ) external onlyAccountOrOperator(account) {
        address paymaster = _configs[account].paymaster;
        bytes memory callData = abi.encodeWithSelector(IERC20.approve.selector, paymaster, amount);
        bytes memory execData = ExecutionLib.encodeSingle(gasToken, 0, callData);

        IERC7579Account(account).executeFromExecutor(ModeLib.encodeSimpleSingle(), execData);
        emit PaymasterGasApproved(account, gasToken, paymaster, amount);
    }

    /// @notice Bridges a SuperchainERC20 token from Ink L2 to another OP Stack Superchain L2
    ///         using `ISuperchainTokenBridge.sendERC20`, automatically deducting and accumulating
    ///         the configured protocol fee.
    /// @dev SpendingLimitHook's postCheck() automatically detects the burned token balance delta
    ///      and enforces the account's period spending cap without double-counting the fee transfer.
    function bridgeSuperchainLiquidity(
        address account,
        address superchainToken,
        address recipient,
        uint256 amount,
        uint256 destinationChainId
    ) external onlyAccountOrOperator(account) returns (bytes32 msgHash) {
        if (amount == 0) revert ZeroAmount();
        if (destinationChainId == block.chainid) revert SameChainBridgeNotAllowed(destinationChainId);

        ExecutorConfig storage cfg = _configs[account];
        if (cfg.maxSingleBridgeAmount > 0 && amount > cfg.maxSingleBridgeAmount) {
            revert BridgeLimitExceeded(amount, cfg.maxSingleBridgeAmount);
        }

        (uint256 feeAmount, uint256 netAmount) = calculateFeeForAccount(account, amount);

        bytes memory bridgeCallData = abi.encodeWithSelector(
            ISuperchainTokenBridge.sendERC20.selector,
            superchainToken,
            recipient,
            netAmount,
            destinationChainId
        );

        bytes[] memory ret;
        if (feeAmount > 0) {
            Execution[] memory execs = new Execution[](2);
            execs[0] = Execution({
                target: superchainToken,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.transfer.selector, address(this), feeAmount)
            });
            execs[1] = Execution({
                target: cfg.superchainBridge,
                value: 0,
                callData: bridgeCallData
            });
            ret = IERC7579Account(account).executeFromExecutor(
                ModeLib.encodeSimpleBatch(),
                ExecutionLib.encodeBatch(execs)
            );
            accumulatedFees[superchainToken] += feeAmount;
            emit ProtocolFeeCollected(account, superchainToken, feeAmount, treasury);
            if (ret.length > 1 && ret[1].length == 32) {
                msgHash = abi.decode(ret[1], (bytes32));
            }
        } else {
            bytes memory execData = ExecutionLib.encodeSingle(cfg.superchainBridge, 0, bridgeCallData);
            ret = IERC7579Account(account).executeFromExecutor(ModeLib.encodeSimpleSingle(), execData);
            if (ret.length > 0 && ret[0].length == 32) {
                msgHash = abi.decode(ret[0], (bytes32));
            }
        }

        if (feeTierManager != address(0)) {
            IFeeTierManager(feeTierManager).recordVolume(account, superchainToken, amount);
        }
        emit SuperchainLiquidityBridged(
            account,
            superchainToken,
            recipient,
            netAmount,
            feeAmount,
            destinationChainId,
            msgHash
        );
    }
}
