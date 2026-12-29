// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../../interfaces/IERC20.sol";
import { IDEXRouter, IRevenueVault, IYieldVault } from "../../interfaces/IDeFiProtocols.sol";
import { IFeeTierManager } from "../../revenue/AgentFlowFeeTierManager.sol";
import { Execution, IERC7579Account } from "../../interfaces/IERC7579Account.sol";
import { IExecutor, MODULE_TYPE_EXECUTOR } from "../../interfaces/IERC7579Modules.sol";
import { ModeLib } from "../../libraries/ModeLib.sol";
import { ExecutionLib } from "../../libraries/ExecutionLib.sol";

/// @title AgentDeFiExecutor
/// @notice Revenue-generating ERC-7579 Type 2 Executor enabling autonomous agents on Ink L2
///         to execute slippage-protected DEX swaps and yield vault deposits/withdrawals
///         while streaming protocol fees directly into `AgentFlowRevenueVault`.
/// @dev Every execution runs through `IERC7579Account.executeFromExecutor()`, guaranteeing that
///      the account's `SpendingLimitHook` enforces daily caps & whitelists with zero bypass.
contract AgentDeFiExecutor is IExecutor {
    uint16 public constant MAX_FEE_BPS = 500; // Maximum 5.00% hard cap
    uint256 public constant BPS_DENOMINATOR = 10_000;

    struct AccountDeFiConfig {
        address operator; // Authorized off-chain AI agent keeper
        bool paused;      // Account-level emergency circuit breaker
    }

    address public owner;
    address public revenueVault;
    address public feeTierManager; // Optional shared volume-tiered fee manager
    uint16 public swapFeeBps;      // Fallback base swap fee (e.g., 8 = 0.08%)
    uint16 public vaultFeeBps;     // Fallback base vault deposit fee (e.g., 5 = 0.05%)

    uint8 private constant ACTION_SWAP = 0;
    uint8 private constant ACTION_VAULT = 1;

    mapping(address account => AccountDeFiConfig) private _configs;
    mapping(address account => bool) private _initialized;

    error NotInitialized(address account);
    error UnauthorizedOwner(address caller);
    error UnauthorizedOperator(address caller);
    error AccountPaused(address account);
    error InvalidRevenueVault();
    error FeeTooHigh(uint16 attemptedBps, uint16 maxBps);
    error ZeroAmount();
    error InvalidSwapPath();
    error DeadlineExpired(uint256 deadline, uint256 currentTimestamp);
    error SlippageExceeded(uint256 actualOut, uint256 minOut);

    event RevenueVaultUpdated(address indexed previousVault, address indexed newVault);
    event FeeTierManagerUpdated(address indexed previousManager, address indexed newManager);
    event SwapFeeBpsUpdated(uint16 previousBps, uint16 newBps);
    event VaultFeeBpsUpdated(uint16 previousBps, uint16 newBps);
    event AccountDeFiConfigured(address indexed account, address indexed operator, bool paused);
    event AgentSwapExecuted(
        address indexed account,
        address indexed router,
        address indexed tokenIn,
        address tokenOut,
        uint256 netAmountIn,
        uint256 feeAmount,
        uint256 amountOut
    );
    event AgentYieldDeposited(
        address indexed account,
        address indexed vault,
        address indexed asset,
        uint256 netAssets,
        uint256 feeAmount,
        uint256 sharesReceived
    );
    event AgentYieldWithdrawn(
        address indexed account,
        address indexed vault,
        uint256 assetsWithdrawn,
        uint256 sharesBurned
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedOwner(msg.sender);
        _;
    }

    modifier onlyAccountOrOperator(address account) {
        if (!_initialized[account]) revert NotInitialized(account);
        AccountDeFiConfig storage cfg = _configs[account];
        if (cfg.paused) revert AccountPaused(account);
        if (msg.sender != account && msg.sender != cfg.operator) {
            revert UnauthorizedOperator(msg.sender);
        }
        _;
    }

    constructor(address revenueVault_, uint16 swapFeeBps_, uint16 vaultFeeBps_) {
        if (revenueVault_ == address(0)) revert InvalidRevenueVault();
        if (swapFeeBps_ > MAX_FEE_BPS) revert FeeTooHigh(swapFeeBps_, MAX_FEE_BPS);
        if (vaultFeeBps_ > MAX_FEE_BPS) revert FeeTooHigh(vaultFeeBps_, MAX_FEE_BPS);

        owner = msg.sender;
        revenueVault = revenueVault_;
        swapFeeBps = swapFeeBps_;
        vaultFeeBps = vaultFeeBps_;
    }

    // -------------------------------------------------------------------------
    // Protocol Fee Admin (Owner Only)
    // -------------------------------------------------------------------------

    function setRevenueVault(address newVault) external onlyOwner {
        if (newVault == address(0)) revert InvalidRevenueVault();
        emit RevenueVaultUpdated(revenueVault, newVault);
        revenueVault = newVault;
    }

    function setFeeTierManager(address newManager) external onlyOwner {
        emit FeeTierManagerUpdated(feeTierManager, newManager);
        feeTierManager = newManager;
    }

    function getEffectiveSwapFeeBps(address account) public view returns (uint16) {
        if (feeTierManager != address(0)) {
            return IFeeTierManager(feeTierManager).getEffectiveFeeBps(account, ACTION_SWAP);
        }
        return swapFeeBps;
    }

    function getEffectiveVaultFeeBps(address account) public view returns (uint16) {
        if (feeTierManager != address(0)) {
            return IFeeTierManager(feeTierManager).getEffectiveFeeBps(account, ACTION_VAULT);
        }
        return vaultFeeBps;
    }

    function setSwapFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newFeeBps, MAX_FEE_BPS);
        emit SwapFeeBpsUpdated(swapFeeBps, newFeeBps);
        swapFeeBps = newFeeBps;
    }

    function setVaultFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newFeeBps, MAX_FEE_BPS);
        emit VaultFeeBpsUpdated(vaultFeeBps, newFeeBps);
        vaultFeeBps = newFeeBps;
    }

    // -------------------------------------------------------------------------
    // ERC-7579 Module Lifecycle
    // -------------------------------------------------------------------------

    function onInstall(bytes calldata data) external override {
        _initialized[msg.sender] = true;
        AccountDeFiConfig memory cfg;
        if (data.length > 0) {
            cfg = abi.decode(data, (AccountDeFiConfig));
        }
        _configs[msg.sender] = cfg;
        emit AccountDeFiConfigured(msg.sender, cfg.operator, cfg.paused);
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

    /// @notice Called by the Smart Account to update its operator or toggle the emergency circuit breaker.
    function setAccountConfig(address operator, bool paused) external {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        _configs[msg.sender] = AccountDeFiConfig({ operator: operator, paused: paused });
        emit AccountDeFiConfigured(msg.sender, operator, paused);
    }

    function getAccountConfig(address account) external view returns (AccountDeFiConfig memory) {
        return _configs[account];
    }

    // -------------------------------------------------------------------------
    // Revenue-Generating Autonomous DeFi Actions
    // -------------------------------------------------------------------------

    /// @notice Executes a slippage-protected DEX swap on behalf of `account`, automatically
    ///         routing `swapFeeBps` into `AgentFlowRevenueVault` and clearing residual router allowance.
    function executeSwap(
        address account,
        address router,
        address[] calldata path,
        uint256 amountIn,
        uint256 minAmountOut,
        uint256 deadline
    ) external onlyAccountOrOperator(account) returns (uint256 amountOut) {
        if (amountIn == 0) revert ZeroAmount();
        if (path.length < 2) revert InvalidSwapPath();
        if (block.timestamp > deadline) revert DeadlineExpired(deadline, block.timestamp);

        address tokenIn = path[0];
        address tokenOut = path[path.length - 1];

        uint256 effectiveBps = getEffectiveSwapFeeBps(account);
        uint256 feeAmount = (amountIn * effectiveBps) / BPS_DENOMINATOR;
        uint256 netAmountIn = amountIn - feeAmount;

        uint256 outBalanceBefore = IERC20(tokenOut).balanceOf(account);

        if (feeAmount > 0) {
            Execution[] memory execs = new Execution[](4);
            execs[0] = Execution({
                target: tokenIn,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.transfer.selector, revenueVault, feeAmount)
            });
            execs[1] = Execution({
                target: tokenIn,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, router, netAmountIn)
            });
            execs[2] = Execution({
                target: router,
                value: 0,
                callData: abi.encodeWithSelector(
                    IDEXRouter.swapExactTokensForTokens.selector,
                    netAmountIn,
                    minAmountOut,
                    path,
                    account,
                    deadline
                )
            });
            execs[3] = Execution({
                target: tokenIn,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, router, 0)
            });

            IERC7579Account(account).executeFromExecutor(
                ModeLib.encodeSimpleBatch(),
                ExecutionLib.encodeBatch(execs)
            );
            _notifyRevenueVault(tokenIn, feeAmount);
        } else {
            Execution[] memory execs = new Execution[](3);
            execs[0] = Execution({
                target: tokenIn,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, router, netAmountIn)
            });
            execs[1] = Execution({
                target: router,
                value: 0,
                callData: abi.encodeWithSelector(
                    IDEXRouter.swapExactTokensForTokens.selector,
                    netAmountIn,
                    minAmountOut,
                    path,
                    account,
                    deadline
                )
            });
            execs[2] = Execution({
                target: tokenIn,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, router, 0)
            });

            IERC7579Account(account).executeFromExecutor(
                ModeLib.encodeSimpleBatch(),
                ExecutionLib.encodeBatch(execs)
            );
        }

        uint256 outBalanceAfter = IERC20(tokenOut).balanceOf(account);
        amountOut = outBalanceAfter - outBalanceBefore;
        if (amountOut < minAmountOut) revert SlippageExceeded(amountOut, minAmountOut);

        _recordAccountVolume(account, tokenIn, amountIn);
        emit AgentSwapExecuted(account, router, tokenIn, tokenOut, netAmountIn, feeAmount, amountOut);
    }

    /// @notice Deposits idle agent capital into an ERC-4626-compatible yield vault, automatically
    ///         routing `vaultFeeBps` into `AgentFlowRevenueVault` and minting vault shares directly to `account`.
    function depositToYieldVault(
        address account,
        address vault,
        address asset,
        uint256 amount
    ) external onlyAccountOrOperator(account) returns (uint256 shares) {
        if (amount == 0) revert ZeroAmount();

        uint256 effectiveBps = getEffectiveVaultFeeBps(account);
        uint256 feeAmount = (amount * effectiveBps) / BPS_DENOMINATOR;
        uint256 netAssets = amount - feeAmount;

        bytes[] memory ret;
        if (feeAmount > 0) {
            Execution[] memory execs = new Execution[](4);
            execs[0] = Execution({
                target: asset,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.transfer.selector, revenueVault, feeAmount)
            });
            execs[1] = Execution({
                target: asset,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, vault, netAssets)
            });
            execs[2] = Execution({
                target: vault,
                value: 0,
                callData: abi.encodeWithSelector(IYieldVault.deposit.selector, netAssets, account)
            });
            execs[3] = Execution({
                target: asset,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, vault, 0)
            });

            ret = IERC7579Account(account).executeFromExecutor(
                ModeLib.encodeSimpleBatch(),
                ExecutionLib.encodeBatch(execs)
            );
            _notifyRevenueVault(asset, feeAmount);
            if (ret.length > 2 && ret[2].length == 32) {
                shares = abi.decode(ret[2], (uint256));
            }
        } else {
            Execution[] memory execs = new Execution[](3);
            execs[0] = Execution({
                target: asset,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, vault, netAssets)
            });
            execs[1] = Execution({
                target: vault,
                value: 0,
                callData: abi.encodeWithSelector(IYieldVault.deposit.selector, netAssets, account)
            });
            execs[2] = Execution({
                target: asset,
                value: 0,
                callData: abi.encodeWithSelector(IERC20.approve.selector, vault, 0)
            });

            ret = IERC7579Account(account).executeFromExecutor(
                ModeLib.encodeSimpleBatch(),
                ExecutionLib.encodeBatch(execs)
            );
            if (ret.length > 1 && ret[1].length == 32) {
                shares = abi.decode(ret[1], (uint256));
            }
        }

        _recordAccountVolume(account, asset, amount);
        emit AgentYieldDeposited(account, vault, asset, netAssets, feeAmount, shares);
    }

    /// @notice Withdraws principal + earned yield from a yield vault directly back to `account`.
    function withdrawFromYieldVault(
        address account,
        address vault,
        uint256 assets
    ) external onlyAccountOrOperator(account) returns (uint256 sharesBurned) {
        if (assets == 0) revert ZeroAmount();

        bytes memory callData = abi.encodeWithSelector(IYieldVault.withdraw.selector, assets, account, account);
        bytes[] memory ret = IERC7579Account(account).executeFromExecutor(
            ModeLib.encodeSimpleSingle(),
            ExecutionLib.encodeSingle(vault, 0, callData)
        );
        if (ret.length > 0 && ret[0].length == 32) {
            sharesBurned = abi.decode(ret[0], (uint256));
        }

        emit AgentYieldWithdrawn(account, vault, assets, sharesBurned);
    }

    function _notifyRevenueVault(address token, uint256 feeAmount) private {
        // Best-effort notification if revenueVault implements IRevenueVault
        (bool ok, ) = revenueVault.call(
            abi.encodeWithSelector(IRevenueVault.recordRevenue.selector, token, feeAmount)
        );
        (ok);
    }

    function _recordAccountVolume(address account, address token, uint256 amount) private {
        if (feeTierManager != address(0)) {
            IFeeTierManager(feeTierManager).recordVolume(account, token, amount);
        }
    }
}
