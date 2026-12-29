// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../../interfaces/IERC20.sol";
import { Execution, IERC7579Account } from "../../interfaces/IERC7579Account.sol";
import { IHook, MODULE_TYPE_HOOK } from "../../interfaces/IERC7579Modules.sol";
import { CallType, ModeCode, ModeLib } from "../../libraries/ModeLib.sol";
import { InkConstants } from "../../libraries/InkConstants.sol";

/// @title SpendingLimitHook
/// @notice ERC-7579 Type 4 Global Hook enforcing on-chain token & native ETH period-based spending limits
///         plus target contract and recipient whitelists for autonomous agents on Ink L2.
/// @dev Defense-in-depth design:
///      - preCheck() inspects ERC-7579 execute / executeFromExecutor payloads (single & batch):
///        * Enforces target contract whitelist & recipient/spender whitelist when enabled.
///        * Inspects native ETH value, ERC-20 transfer(0xa9059cbb), approve(0x095ea7b3),
///          and transferFrom(0x23b872dd) outflows against rolling period budgets.
///        * Captures pre-execution token/ETH balance snapshots.
///      - postCheck() computes actual on-chain balance deltas for monitored tokens & ETH so indirect
///        outflows (e.g., SuperchainTokenBridge.sendERC20 or DEX router pulls) cannot bypass period caps.
contract SpendingLimitHook is IHook {
    using ModeLib for ModeCode;

    /// @notice Represents native ETH in tokenLimits mapping
    address public constant NATIVE_TOKEN = address(0);

    struct TokenLimitConfig {
        address token;          // address(0) for native ETH, or ERC-20 contract address
        uint256 limit;          // Maximum spendable amount per period
        uint48 periodDuration;  // Period window in seconds (e.g., 86400 for 24h)
    }

    struct TokenLimitState {
        uint256 limit;
        uint256 spent;
        uint48 periodDuration;
        uint48 periodStart;
        bool enabled;
    }

    struct InitConfig {
        bool whitelistEnabled;
        address[] whitelistedTargets;
        address[] whitelistedRecipients;
        TokenLimitConfig[] tokenLimits;
    }

    struct BalanceSnapshot {
        address token;
        uint256 balanceBefore;
        uint256 accountedOutflow;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------
    mapping(address account => bool) private _initialized;
    mapping(address account => bool) public whitelistEnabled;
    mapping(address account => mapping(address target => bool)) public whitelistedTargets;
    mapping(address account => mapping(address recipient => bool)) public whitelistedRecipients;
    mapping(address account => mapping(address token => TokenLimitState)) private _tokenLimits;
    mapping(address account => address[]) private _monitoredTokens;
    mapping(address account => mapping(address token => bool)) private _isMonitoredToken;

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------
    error NotInitialized(address account);
    error InvalidPeriodDuration();
    error TargetNotWhitelisted(address target);
    error RecipientNotWhitelisted(address recipient);
    error SpendingLimitExceeded(address token, uint256 attemptedTotal, uint256 limit);
    error DelegateCallBlockedByHook();

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------
    event WhitelistModeUpdated(address indexed account, bool enabled);
    event TargetWhitelistUpdated(address indexed account, address indexed target, bool allowed);
    event RecipientWhitelistUpdated(address indexed account, address indexed recipient, bool allowed);
    event TokenLimitConfigured(
        address indexed account,
        address indexed token,
        uint256 limit,
        uint48 periodDuration
    );
    event TokenLimitRemoved(address indexed account, address indexed token);
    event SpendRecorded(
        address indexed account,
        address indexed token,
        uint256 amount,
        uint256 periodSpent,
        uint256 periodLimit
    );

    // -------------------------------------------------------------------------
    // ERC-7579 Module Lifecycle
    // -------------------------------------------------------------------------

    function onInstall(bytes calldata data) external override {
        _initialized[msg.sender] = true;
        if (data.length > 0) {
            InitConfig memory cfg = abi.decode(data, (InitConfig));
            whitelistEnabled[msg.sender] = cfg.whitelistEnabled;
            emit WhitelistModeUpdated(msg.sender, cfg.whitelistEnabled);

            for (uint256 i = 0; i < cfg.whitelistedTargets.length; ++i) {
                whitelistedTargets[msg.sender][cfg.whitelistedTargets[i]] = true;
                emit TargetWhitelistUpdated(msg.sender, cfg.whitelistedTargets[i], true);
            }

            for (uint256 i = 0; i < cfg.whitelistedRecipients.length; ++i) {
                whitelistedRecipients[msg.sender][cfg.whitelistedRecipients[i]] = true;
                emit RecipientWhitelistUpdated(msg.sender, cfg.whitelistedRecipients[i], true);
            }

            for (uint256 i = 0; i < cfg.tokenLimits.length; ++i) {
                _setTokenLimit(msg.sender, cfg.tokenLimits[i]);
            }
        }
    }

    function onUninstall(bytes calldata) external override {
        address[] storage tokens = _monitoredTokens[msg.sender];
        for (uint256 i = 0; i < tokens.length; ++i) {
            delete _tokenLimits[msg.sender][tokens[i]];
            delete _isMonitoredToken[msg.sender][tokens[i]];
        }
        delete _monitoredTokens[msg.sender];
        whitelistEnabled[msg.sender] = false;
        _initialized[msg.sender] = false;
    }

    function isModuleType(uint256 moduleTypeId) external pure override returns (bool) {
        return moduleTypeId == MODULE_TYPE_HOOK;
    }

    function isInitialized(address smartAccount) external view override returns (bool) {
        return _initialized[smartAccount];
    }

    // -------------------------------------------------------------------------
    // Policy Management (Called by the Smart Account)
    // -------------------------------------------------------------------------

    function setWhitelistEnabled(bool enabled) external {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        whitelistEnabled[msg.sender] = enabled;
        emit WhitelistModeUpdated(msg.sender, enabled);
    }

    function setTargetWhitelist(address target, bool allowed) external {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        whitelistedTargets[msg.sender][target] = allowed;
        emit TargetWhitelistUpdated(msg.sender, target, allowed);
    }

    function setRecipientWhitelist(address recipient, bool allowed) external {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        whitelistedRecipients[msg.sender][recipient] = allowed;
        emit RecipientWhitelistUpdated(msg.sender, recipient, allowed);
    }

    function setTokenLimit(address token, uint256 limit, uint48 periodDuration) external {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        _setTokenLimit(msg.sender, TokenLimitConfig({ token: token, limit: limit, periodDuration: periodDuration }));
    }

    function removeTokenLimit(address token) external {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        delete _tokenLimits[msg.sender][token];
        emit TokenLimitRemoved(msg.sender, token);
    }

    // -------------------------------------------------------------------------
    // ERC-7579 IHook: preCheck & postCheck
    // -------------------------------------------------------------------------

    function preCheck(
        address,
        uint256,
        bytes calldata msgData
    ) external override returns (bytes memory hookData) {
        address account = msg.sender;
        if (!_initialized[account] || msgData.length < 4) {
            return "";
        }

        bytes4 outerSelector = bytes4(msgData[0:4]);
        if (
            outerSelector != IERC7579Account.execute.selector &&
            outerSelector != IERC7579Account.executeFromExecutor.selector
        ) {
            // Administrative account functions (installModule, uninstallModule, etc.) pass through;
            // they are protected by the validator layer (owner only, never SmartSessions).
            return "";
        }

        (ModeCode mode, bytes memory executionCalldata) = abi.decode(msgData[4:], (ModeCode, bytes));
        (CallType callType, , , ) = mode.decode();

        // Snapshot all monitored tokens BEFORE execution so postCheck can catch indirect outflows
        address[] storage monitored = _monitoredTokens[account];
        BalanceSnapshot[] memory snapshots = new BalanceSnapshot[](monitored.length);
        for (uint256 i = 0; i < monitored.length; ++i) {
            address tok = monitored[i];
            snapshots[i] = BalanceSnapshot({
                token: tok,
                balanceBefore: _readBalance(account, tok),
                accountedOutflow: 0
            });
        }

        if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_SINGLE)) {
            (address target, uint256 value, bytes memory innerData) = _decodeSingleMemory(executionCalldata);
            _enforceSingleExecution(account, target, value, innerData, snapshots);
        } else if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_BATCH)) {
            Execution[] memory execs = abi.decode(executionCalldata, (Execution[]));
            for (uint256 i = 0; i < execs.length; ++i) {
                _enforceSingleExecution(account, execs[i].target, execs[i].value, execs[i].callData, snapshots);
            }
        } else if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_DELEGATECALL)) {
            // Prevent delegatecall from bypassing spending limit checks
            revert DelegateCallBlockedByHook();
        }

        return abi.encode(snapshots);
    }

    function postCheck(bytes calldata hookData) external override {
        address account = msg.sender;
        if (hookData.length == 0 || !_initialized[account]) {
            return;
        }

        BalanceSnapshot[] memory snapshots = abi.decode(hookData, (BalanceSnapshot[]));
        for (uint256 i = 0; i < snapshots.length; ++i) {
            BalanceSnapshot memory snap = snapshots[i];
            TokenLimitState storage state = _tokenLimits[account][snap.token];
            if (!state.enabled) continue;

            uint256 balanceAfter = _readBalance(account, snap.token);
            if (snap.balanceBefore > balanceAfter) {
                uint256 actualDelta = snap.balanceBefore - balanceAfter;
                // Charge only the unaccounted portion (prevents double-counting explicit transfer/ETH calls
                // while still catching indirect burns/pulls such as SuperchainTokenBridge.sendERC20)
                if (actualDelta > snap.accountedOutflow) {
                    uint256 extraOutflow = actualDelta - snap.accountedOutflow;
                    _recordSpend(account, snap.token, extraOutflow);
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // View Helpers
    // -------------------------------------------------------------------------

    function getTokenLimit(address account, address token) external view returns (TokenLimitState memory) {
        return _tokenLimits[account][token];
    }

    function getRemainingAllowance(address account, address token) external view returns (uint256) {
        TokenLimitState storage state = _tokenLimits[account][token];
        if (!state.enabled) return type(uint256).max;
        if (block.timestamp >= uint256(state.periodStart) + uint256(state.periodDuration)) {
            return state.limit;
        }
        return state.limit > state.spent ? state.limit - state.spent : 0;
    }

    function getMonitoredTokens(address account) external view returns (address[] memory) {
        return _monitoredTokens[account];
    }

    // -------------------------------------------------------------------------
    // Internal Enforcement Logic
    // -------------------------------------------------------------------------

    function _setTokenLimit(address account, TokenLimitConfig memory cfg) private {
        if (cfg.periodDuration == 0) revert InvalidPeriodDuration();

        if (!_isMonitoredToken[account][cfg.token]) {
            _isMonitoredToken[account][cfg.token] = true;
            _monitoredTokens[account].push(cfg.token);
        }

        _tokenLimits[account][cfg.token] = TokenLimitState({
            limit: cfg.limit,
            spent: 0,
            periodDuration: cfg.periodDuration,
            periodStart: uint48(block.timestamp),
            enabled: true
        });

        emit TokenLimitConfigured(account, cfg.token, cfg.limit, cfg.periodDuration);
    }

    function _enforceSingleExecution(
        address account,
        address target,
        uint256 value,
        bytes memory innerData,
        BalanceSnapshot[] memory snapshots
    ) private {
        bool enforceWhitelist = whitelistEnabled[account];

        // Allow self-calls (account config) and hook policy calls without requiring target whitelist
        bool isSelfOrHook = (target == account || target == address(this));
        if (enforceWhitelist && !isSelfOrHook && !whitelistedTargets[account][target]) {
            revert TargetNotWhitelisted(target);
        }

        // 1. Native ETH outflow check
        if (value > 0) {
            if (enforceWhitelist && !isSelfOrHook && !whitelistedRecipients[account][target]) {
                revert RecipientNotWhitelisted(target);
            }
            _recordSpend(account, NATIVE_TOKEN, value);
            _addAccountedOutflow(snapshots, NATIVE_TOKEN, value);
        }

        // 2. ERC-20 calldata inspection (transfer, approve, transferFrom)
        if (innerData.length >= 4) {
            bytes4 selector;
            assembly {
                selector := mload(add(innerData, 0x20))
            }

            if (selector == InkConstants.SELECTOR_ERC20_TRANSFER && innerData.length >= 68) {
                (address to, uint256 amount) = _decodeAddressUint(innerData);
                if (enforceWhitelist && !whitelistedRecipients[account][to]) {
                    revert RecipientNotWhitelisted(to);
                }
                if (amount > 0) {
                    _recordSpend(account, target, amount);
                    _addAccountedOutflow(snapshots, target, amount);
                }
            } else if (selector == InkConstants.SELECTOR_ERC20_APPROVE && innerData.length >= 68) {
                (address spender, uint256 amount) = _decodeAddressUint(innerData);
                // Approving 0 (revoking allowance) is always permitted without consuming budget
                if (amount > 0) {
                    if (enforceWhitelist && !whitelistedRecipients[account][spender]) {
                        revert RecipientNotWhitelisted(spender);
                    }
                    // Record spending budget on approve and credit accountedOutflow so an immediate
                    // router/vault transferFrom within the same batch is not double-counted in postCheck.
                    _recordSpend(account, target, amount);
                    _addAccountedOutflow(snapshots, target, amount);
                }
            } else if (selector == InkConstants.SELECTOR_ERC20_TRANSFER_FROM && innerData.length >= 100) {
                (address from, address to, uint256 amount) = _decodeTransferFrom(innerData);
                if (enforceWhitelist && !whitelistedRecipients[account][to]) {
                    revert RecipientNotWhitelisted(to);
                }
                if (from == account && amount > 0) {
                    _recordSpend(account, target, amount);
                    _addAccountedOutflow(snapshots, target, amount);
                }
            }
        }
    }

    function _recordSpend(address account, address token, uint256 amount) private {
        TokenLimitState storage state = _tokenLimits[account][token];
        if (!state.enabled) return;

        // Roll period window forward if expired
        if (block.timestamp >= uint256(state.periodStart) + uint256(state.periodDuration)) {
            state.periodStart = uint48(block.timestamp);
            state.spent = 0;
        }

        uint256 newSpent = state.spent + amount;
        if (newSpent > state.limit) {
            revert SpendingLimitExceeded(token, newSpent, state.limit);
        }
        state.spent = newSpent;

        emit SpendRecorded(account, token, amount, newSpent, state.limit);
    }

    function _addAccountedOutflow(
        BalanceSnapshot[] memory snapshots,
        address token,
        uint256 amount
    ) private pure {
        for (uint256 i = 0; i < snapshots.length; ++i) {
            if (snapshots[i].token == token) {
                snapshots[i].accountedOutflow += amount;
                return;
            }
        }
    }

    function _readBalance(address account, address token) private view returns (uint256) {
        if (token == NATIVE_TOKEN) {
            return account.balance;
        }
        (bool ok, bytes memory data) = token.staticcall(abi.encodeWithSelector(IERC20.balanceOf.selector, account));
        if (!ok || data.length < 32) return 0;
        return abi.decode(data, (uint256));
    }

    function _decodeSingleMemory(
        bytes memory executionCalldata
    ) private pure returns (address target, uint256 value, bytes memory innerData) {
        uint256 dataLen = executionCalldata.length - 52;
        innerData = new bytes(dataLen);
        assembly {
            let ptr := add(executionCalldata, 0x20)
            target := shr(96, mload(ptr))
            value := mload(add(ptr, 20))
        }
        for (uint256 i = 0; i < dataLen; ++i) {
            innerData[i] = executionCalldata[52 + i];
        }
    }

    function _decodeAddressUint(bytes memory data) private pure returns (address addr, uint256 amount) {
        assembly {
            addr := and(mload(add(data, 0x24)), 0xffffffffffffffffffffffffffffffffffffffff)
            amount := mload(add(data, 0x44))
        }
    }

    function _decodeTransferFrom(
        bytes memory data
    ) private pure returns (address from, address to, uint256 amount) {
        assembly {
            from := and(mload(add(data, 0x24)), 0xffffffffffffffffffffffffffffffffffffffff)
            to := and(mload(add(data, 0x44)), 0xffffffffffffffffffffffffffffffffffffffff)
            amount := mload(add(data, 0x64))
        }
    }
}
