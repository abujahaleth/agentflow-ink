// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { PackedUserOperation, ValidationDataLib } from "../../interfaces/IERC4337.sol";
import { Execution, IERC7579Account } from "../../interfaces/IERC7579Account.sol";
import { IValidator, MODULE_TYPE_VALIDATOR } from "../../interfaces/IERC7579Modules.sol";
import { CallType, ModeCode, ModeLib } from "../../libraries/ModeLib.sol";
import { ExecutionLib } from "../../libraries/ExecutionLib.sol";
import { ECDSALib } from "../../libraries/ECDSALib.sol";
import { InkConstants } from "../../libraries/InkConstants.sol";

/// @title SmartSessionsValidator
/// @notice ERC-7579 Type 1 Validator implementing SmartSessions for autonomous AI agents on Ink L2.
/// @dev Enforces:
///      1. Target contract scoping
///      2. Function selector allowlisting (including ERC-20 transfer 0xa9059cbb & approve 0x095ea7b3)
///      3. Per-session and per-action usage limits (maxUses / usedCount)
///      4. Hard expiry (validUntil mandatory non-zero, enforced both on-chain & via ERC-4337 validationData)
///      5. Zero delegatecall & zero module-admin privilege escalation for session keys
contract SmartSessionsValidator is IValidator {
    using ModeLib for ModeCode;

    bytes4 internal constant ERC1271_MAGIC_VALUE = 0x1626ba7e;
    bytes4 internal constant ERC1271_INVALID = 0xffffffff;

    /// @notice Policy scoped to a specific (target contract, function selector) pair
    struct ActionRule {
        address target;
        bytes4 selector;
        uint64 maxUses;       // 0 means governed solely by session maxTotalUses; >0 enforces per-action cap
        uint256 valueLimit;   // Max native ETH value per single call to this action
    }

    /// @notice Configuration payload used to enable a new SmartSession
    struct SessionConfig {
        address sessionKey;   // Ephemeral EOA / agent signing key
        bytes32 salt;         // Salt allowing multiple distinct sessions for the same sessionKey
        uint64 maxTotalUses;  // Maximum total UserOp executions allowed across the session (must be > 0)
        uint48 validAfter;    // Unix timestamp when session becomes active
        uint48 validUntil;    // Mandatory hard expiry Unix timestamp (must be > validAfter and > 0)
        ActionRule[] actions; // Allowed (target, selector) pairs
    }

    struct StoredSession {
        address sessionKey;
        uint64 maxTotalUses;
        uint64 usedCount;
        uint48 validAfter;
        uint48 validUntil;
        bool active;
        bool revoked;
    }

    struct StoredActionPolicy {
        uint64 maxUses;
        uint64 usedCount;
        uint256 valueLimit;
        bool enabled;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------
    mapping(address account => bool) private _initialized;
    mapping(address account => mapping(bytes32 permissionId => StoredSession)) private _sessions;
    mapping(address account => mapping(bytes32 permissionId => mapping(bytes32 actionId => StoredActionPolicy)))
        private _actionPolicies;
    mapping(address account => bytes32[]) private _accountPermissionIds;

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------
    error InvalidSessionKey();
    error InvalidExpiryRange(uint48 validAfter, uint48 validUntil);
    error InvalidUsageLimit();
    error EmptyActions();
    error SessionAlreadyExists(bytes32 permissionId);
    error SessionNotFound(bytes32 permissionId);
    error NotInitialized(address account);

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------
    event SmartSessionEnabled(
        address indexed account,
        bytes32 indexed permissionId,
        address indexed sessionKey,
        uint64 maxTotalUses,
        uint48 validAfter,
        uint48 validUntil
    );
    event SmartSessionActionAdded(
        address indexed account,
        bytes32 indexed permissionId,
        address indexed target,
        bytes4 selector,
        uint64 maxUses,
        uint256 valueLimit
    );
    event SmartSessionUsed(
        address indexed account,
        bytes32 indexed permissionId,
        uint64 newTotalUsedCount
    );
    event SmartSessionRevoked(address indexed account, bytes32 indexed permissionId);

    // -------------------------------------------------------------------------
    // ERC-7579 Module Lifecycle
    // -------------------------------------------------------------------------

    /// @notice Installs SmartSessionsValidator on `msg.sender`.
    /// @dev `data` may be empty or abi.encode(SessionConfig[]) to bootstrap initial sessions atomically.
    function onInstall(bytes calldata data) external override {
        _initialized[msg.sender] = true;
        if (data.length > 0) {
            SessionConfig[] memory initialSessions = abi.decode(data, (SessionConfig[]));
            for (uint256 i = 0; i < initialSessions.length; ++i) {
                _enableSession(msg.sender, initialSessions[i]);
            }
        }
    }

    function onUninstall(bytes calldata) external override {
        bytes32[] storage ids = _accountPermissionIds[msg.sender];
        for (uint256 i = 0; i < ids.length; ++i) {
            _sessions[msg.sender][ids[i]].active = false;
            _sessions[msg.sender][ids[i]].revoked = true;
        }
        delete _accountPermissionIds[msg.sender];
        _initialized[msg.sender] = false;
    }

    function isModuleType(uint256 moduleTypeId) external pure override returns (bool) {
        return moduleTypeId == MODULE_TYPE_VALIDATOR;
    }

    function isInitialized(address smartAccount) external view override returns (bool) {
        return _initialized[smartAccount];
    }

    // -------------------------------------------------------------------------
    // Session Management (Called by the Smart Account)
    // -------------------------------------------------------------------------

    /// @notice Enables a custom SmartSession for `msg.sender` (the Smart Account).
    function enableSession(SessionConfig calldata config) external returns (bytes32 permissionId) {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);
        return _enableSession(msg.sender, config);
    }

    /// @notice Convenience helper specifically for autonomous token liquidity/gas sessions:
    ///         grants scoped access to `targetToken` for ERC-20 `transfer` (0xa9059cbb)
    ///         and `approve` (0x095ea7b3) with usage limits and a mandatory hard expiry.
    function enableTokenAgentSession(
        address sessionKey,
        bytes32 salt,
        address targetToken,
        uint64 maxTotalUses,
        uint64 maxTransferUses,
        uint64 maxApproveUses,
        uint48 validAfter,
        uint48 validUntil
    ) external returns (bytes32 permissionId) {
        if (!_initialized[msg.sender]) revert NotInitialized(msg.sender);

        ActionRule[] memory actions = new ActionRule[](2);
        actions[0] = ActionRule({
            target: targetToken,
            selector: InkConstants.SELECTOR_ERC20_TRANSFER, // 0xa9059cbb
            maxUses: maxTransferUses,
            valueLimit: 0
        });
        actions[1] = ActionRule({
            target: targetToken,
            selector: InkConstants.SELECTOR_ERC20_APPROVE, // 0x095ea7b3
            maxUses: maxApproveUses,
            valueLimit: 0
        });

        SessionConfig memory cfg = SessionConfig({
            sessionKey: sessionKey,
            salt: salt,
            maxTotalUses: maxTotalUses,
            validAfter: validAfter,
            validUntil: validUntil,
            actions: actions
        });

        return _enableSession(msg.sender, cfg);
    }

    /// @notice Immediately revokes an active SmartSession.
    function revokeSession(bytes32 permissionId) external {
        StoredSession storage session = _sessions[msg.sender][permissionId];
        if (session.sessionKey == address(0)) revert SessionNotFound(permissionId);
        session.active = false;
        session.revoked = true;
        emit SmartSessionRevoked(msg.sender, permissionId);
    }

    // -------------------------------------------------------------------------
    // ERC-7579 IValidator Implementation
    // -------------------------------------------------------------------------

    /// @notice Validates an ERC-4337 UserOperation signed by a SmartSession key.
    /// @dev `userOp.signature` MUST be packed as: `bytes32 permissionId || bytes65 ecdsaSignature` (97 bytes).
    function validateUserOp(
        PackedUserOperation calldata userOp,
        bytes32 userOpHash
    ) external override returns (uint256) {
        address account = msg.sender;
        if (!_initialized[account] || userOp.signature.length != 97) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        bytes32 permissionId = bytes32(userOp.signature[0:32]);
        bytes calldata rawSig = userOp.signature[32:97];

        StoredSession storage session = _sessions[account][permissionId];
        if (!session.active || session.revoked) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        // Hard expiry & activation window enforcement (on-chain check in addition to ERC-4337 packing)
        if (block.timestamp > session.validUntil || block.timestamp < session.validAfter) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        // Session-level total usage limit check
        if (session.usedCount >= session.maxTotalUses) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        // Verify session key ECDSA signature (accepts raw hash or EIP-191 ethSignedMessageHash)
        if (!_verifySessionSigner(session.sessionKey, userOpHash, rawSig)) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        // Inspect userOp.callData: SmartSessions may ONLY invoke IERC7579Account.execute(ModeCode,bytes)
        if (userOp.callData.length < 4) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }
        bytes4 outerSelector = bytes4(userOp.callData[0:4]);
        if (outerSelector != IERC7579Account.execute.selector) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        (ModeCode mode, bytes memory executionCalldata) = abi.decode(userOp.callData[4:], (ModeCode, bytes));
        (CallType callType, , , ) = mode.decode();

        // Validate every inner execution against target, selector, value limit, and per-action usage limit
        if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_SINGLE)) {
            if (executionCalldata.length < 52) {
                return ValidationDataLib.SIG_VALIDATION_FAILED;
            }
            (address target, uint256 value, bytes memory innerData) = _decodeSingleMemory(executionCalldata);
            if (!_validateAndConsumeAction(account, permissionId, target, value, innerData)) {
                return ValidationDataLib.SIG_VALIDATION_FAILED;
            }
        } else if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_BATCH)) {
            Execution[] memory execs = abi.decode(executionCalldata, (Execution[]));
            if (execs.length == 0) {
                return ValidationDataLib.SIG_VALIDATION_FAILED;
            }
            for (uint256 i = 0; i < execs.length; ++i) {
                if (!_validateAndConsumeAction(account, permissionId, execs[i].target, execs[i].value, execs[i].callData)) {
                    return ValidationDataLib.SIG_VALIDATION_FAILED;
                }
            }
        } else {
            // CALLTYPE_DELEGATECALL and unknown modes are strictly forbidden for session keys
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        // Consume one session use
        session.usedCount += 1;
        emit SmartSessionUsed(account, permissionId, session.usedCount);

        // Pack hard expiry (validUntil) & validAfter into ERC-4337 validationData
        return ValidationDataLib.packValidationData(false, session.validUntil, session.validAfter);
    }

    /// @notice ERC-1271 signature validation for active, non-expired SmartSessions.
    /// @dev `signature` must be `bytes32 permissionId || bytes65 ecdsaSignature` (97 bytes).
    function isValidSignatureWithSender(
        address,
        bytes32 hash,
        bytes calldata signature
    ) external view override returns (bytes4) {
        if (!_initialized[msg.sender] || signature.length != 97) {
            return ERC1271_INVALID;
        }
        bytes32 permissionId = bytes32(signature[0:32]);
        StoredSession storage session = _sessions[msg.sender][permissionId];

        if (
            !session.active ||
            session.revoked ||
            block.timestamp > session.validUntil ||
            block.timestamp < session.validAfter ||
            session.usedCount >= session.maxTotalUses
        ) {
            return ERC1271_INVALID;
        }

        if (_verifySessionSigner(session.sessionKey, hash, signature[32:97])) {
            return ERC1271_MAGIC_VALUE;
        }
        return ERC1271_INVALID;
    }

    // -------------------------------------------------------------------------
    // View Helpers
    // -------------------------------------------------------------------------

    function computePermissionId(
        address account,
        address sessionKey,
        bytes32 salt
    ) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, address(this), account, sessionKey, salt));
    }

    function computeActionId(address target, bytes4 selector) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(target, selector));
    }

    function getSession(address account, bytes32 permissionId) external view returns (StoredSession memory) {
        return _sessions[account][permissionId];
    }

    function getActionPolicy(
        address account,
        bytes32 permissionId,
        address target,
        bytes4 selector
    ) external view returns (StoredActionPolicy memory) {
        return _actionPolicies[account][permissionId][computeActionId(target, selector)];
    }

    function getAccountPermissionIds(address account) external view returns (bytes32[] memory) {
        return _accountPermissionIds[account];
    }

    // -------------------------------------------------------------------------
    // Internal Logic
    // -------------------------------------------------------------------------

    function _enableSession(address account, SessionConfig memory config) private returns (bytes32 permissionId) {
        if (config.sessionKey == address(0)) revert InvalidSessionKey();
        if (config.maxTotalUses == 0) revert InvalidUsageLimit();
        if (config.validUntil == 0 || config.validUntil <= config.validAfter) {
            revert InvalidExpiryRange(config.validAfter, config.validUntil);
        }
        if (config.actions.length == 0) revert EmptyActions();

        permissionId = computePermissionId(account, config.sessionKey, config.salt);
        if (_sessions[account][permissionId].sessionKey != address(0)) {
            revert SessionAlreadyExists(permissionId);
        }

        _sessions[account][permissionId] = StoredSession({
            sessionKey: config.sessionKey,
            maxTotalUses: config.maxTotalUses,
            usedCount: 0,
            validAfter: config.validAfter,
            validUntil: config.validUntil,
            active: true,
            revoked: false
        });
        _accountPermissionIds[account].push(permissionId);

        for (uint256 i = 0; i < config.actions.length; ++i) {
            ActionRule memory rule = config.actions[i];
            bytes32 actionId = computeActionId(rule.target, rule.selector);
            _actionPolicies[account][permissionId][actionId] = StoredActionPolicy({
                maxUses: rule.maxUses,
                usedCount: 0,
                valueLimit: rule.valueLimit,
                enabled: true
            });
            emit SmartSessionActionAdded(
                account,
                permissionId,
                rule.target,
                rule.selector,
                rule.maxUses,
                rule.valueLimit
            );
        }

        emit SmartSessionEnabled(
            account,
            permissionId,
            config.sessionKey,
            config.maxTotalUses,
            config.validAfter,
            config.validUntil
        );
    }

    function _validateAndConsumeAction(
        address account,
        bytes32 permissionId,
        address target,
        uint256 value,
        bytes memory innerData
    ) private returns (bool) {
        // Prevent session keys from calling the Smart Account itself or this validator
        if (target == account || target == address(this)) {
            return false;
        }
        if (innerData.length < 4) {
            return false;
        }

        bytes4 selector;
        assembly {
            selector := mload(add(innerData, 0x20))
        }

        bytes32 actionId = computeActionId(target, selector);
        StoredActionPolicy storage policy = _actionPolicies[account][permissionId][actionId];

        if (!policy.enabled) {
            return false;
        }
        if (value > policy.valueLimit) {
            return false;
        }
        if (policy.maxUses > 0 && policy.usedCount >= policy.maxUses) {
            return false;
        }

        policy.usedCount += 1;
        return true;
    }

    function _verifySessionSigner(
        address expectedSigner,
        bytes32 hash,
        bytes calldata signature
    ) private pure returns (bool) {
        (address signer, bool valid) = ECDSALib.tryRecoverCalldata(hash, signature);
        if (valid && signer == expectedSigner) return true;

        bytes32 ethHash = ECDSALib.toEthSignedMessageHash(hash);
        (signer, valid) = ECDSALib.tryRecoverCalldata(ethHash, signature);
        return valid && signer == expectedSigner;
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
}
