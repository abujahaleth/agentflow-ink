// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IAccount, IERC1271, PackedUserOperation, ValidationDataLib } from "../interfaces/IERC4337.sol";
import { Execution, IERC7579Account } from "../interfaces/IERC7579Account.sol";
import {
    IExecutor,
    IFallback,
    IHook,
    IModule,
    IValidator,
    MODULE_TYPE_EXECUTOR,
    MODULE_TYPE_FALLBACK,
    MODULE_TYPE_HOOK,
    MODULE_TYPE_VALIDATOR
} from "../interfaces/IERC7579Modules.sol";
import { CallType, ExecType, ModeCode, ModeLib } from "../libraries/ModeLib.sol";
import { ExecutionLib } from "../libraries/ExecutionLib.sol";

/// @title AgentFlowAccount
/// @notice Production-grade ERC-4337 + ERC-7579 + EIP-7702 Modular Smart Account for autonomous agents on Ink L2.
/// @dev Uses ERC-7201 namespaced storage so it can be safely used both as a CREATE2 proxy implementation
///      and directly as an EIP-7702 EOA delegation target without storage slot collisions.
contract AgentFlowAccount is IAccount, IERC7579Account, IERC1271 {
    using ModeLib for ModeCode;

    // -------------------------------------------------------------------------
    // ERC-7201 Namespaced Storage
    // keccak256(abi.encode(uint256(keccak256("agentflow.storage.AgentFlowAccount.v1")) - 1)) & ~bytes32(uint256(0xff))
    // -------------------------------------------------------------------------
    bytes32 private constant ACCOUNT_STORAGE_SLOT =
        0x7f1a4c6e3b928d0a51d2e3f81c930c7b40a6e19b37d5c28e0f1a8d74c6b2e900;

    struct FallbackHandlerConfig {
        address handler;
        CallType callType;
    }

    struct ModuleInitSpec {
        uint256 moduleTypeId;
        address module;
        bytes initData;
    }

    struct AccountStorage {
        bool initialized;
        address defaultValidator;
        address globalHook;
        mapping(address => bool) validators;
        mapping(address => bool) executors;
        mapping(bytes4 => FallbackHandlerConfig) fallbacks;
    }

    // -------------------------------------------------------------------------
    // Immutables & Constants
    // -------------------------------------------------------------------------
    address public immutable ENTRY_POINT;
    bytes4 internal constant ERC1271_MAGIC_VALUE = 0x1626ba7e;
    bytes4 internal constant ERC1271_INVALID = 0xffffffff;

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------
    error AlreadyInitialized();
    error UnauthorizedCaller(address caller);
    error UnsupportedModuleType(uint256 moduleTypeId);
    error UnsupportedCallType(CallType callType);
    error UnsupportedExecType(ExecType execType);
    error InvalidModuleAddress();
    error ModuleTypeMismatch(address module, uint256 expectedType);
    error ModuleAlreadyInstalled(uint256 moduleTypeId, address module);
    error ModuleNotInstalled(uint256 moduleTypeId, address module);
    error HookAlreadyInstalled(address existingHook);
    error FallbackHandlerNotFound(bytes4 selector);
    error ExecutionFailed(bytes returnData);

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------
    event AccountInitialized(address indexed account, address indexed defaultValidator, address indexed hook);
    event DefaultValidatorUpdated(address indexed previousValidator, address indexed newValidator);

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------
    modifier onlyEntryPoint() {
        if (msg.sender != ENTRY_POINT) revert UnauthorizedCaller(msg.sender);
        _;
    }

    modifier onlyEntryPointOrSelf() {
        if (msg.sender != ENTRY_POINT && msg.sender != address(this)) {
            revert UnauthorizedCaller(msg.sender);
        }
        _;
    }

    modifier onlyExecutor() {
        if (!_getStorage().executors[msg.sender]) revert UnauthorizedCaller(msg.sender);
        _;
    }

    modifier withGlobalHook() {
        address hook = _getStorage().globalHook;
        bytes memory hookData;
        if (hook != address(0)) {
            hookData = IHook(hook).preCheck(msg.sender, msg.value, msg.data);
        }
        _;
        if (hook != address(0)) {
            IHook(hook).postCheck(hookData);
        }
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------
    constructor(address entryPoint_) {
        require(entryPoint_ != address(0), "AgentFlow: zero EntryPoint");
        ENTRY_POINT = entryPoint_;
    }

    // -------------------------------------------------------------------------
    // Initialization (CREATE2 Proxy & EIP-7702 EOA Bootstrap)
    // -------------------------------------------------------------------------

    /// @notice Initializes the smart account with a default validator and optional hook.
    /// @dev Callable once on proxy deployment or directly by the EOA itself under EIP-7702.
    function initializeAccount(
        address validator,
        bytes calldata validatorInitData,
        address hook,
        bytes calldata hookInitData
    ) external {
        AccountStorage storage s = _getStorage();
        if (s.initialized) revert AlreadyInitialized();
        if (validator == address(0)) revert InvalidModuleAddress();

        s.initialized = true;
        _installValidator(s, validator, validatorInitData);
        s.defaultValidator = validator;

        if (hook != address(0)) {
            _installHook(s, hook, hookInitData);
        }

        emit AccountInitialized(address(this), validator, hook);
    }

    /// @notice Atomically initializes the account with a full modular bundle
    ///         (e.g., ECDSAValidator + SmartSessionsValidator + LiquidityGasExecutor + CallbackFallback + SpendingLimitHook).
    function initializeWithModules(
        address defaultValidator_,
        bytes calldata defaultValidatorInitData,
        ModuleInitSpec[] calldata additionalModules
    ) external {
        AccountStorage storage s = _getStorage();
        if (s.initialized) revert AlreadyInitialized();
        if (defaultValidator_ == address(0)) revert InvalidModuleAddress();

        s.initialized = true;
        _installValidator(s, defaultValidator_, defaultValidatorInitData);
        s.defaultValidator = defaultValidator_;

        uint256 len = additionalModules.length;
        for (uint256 i = 0; i < len; ++i) {
            ModuleInitSpec calldata spec = additionalModules[i];
            _installModuleInternal(s, spec.moduleTypeId, spec.module, spec.initData);
        }

        emit AccountInitialized(address(this), defaultValidator_, s.globalHook);
    }

    // -------------------------------------------------------------------------
    // ERC-4337 IAccount
    // -------------------------------------------------------------------------

    /// @notice Validates an ERC-4337 UserOperation by routing to the selected ERC-7579 Validator.
    /// @dev The validator address is encoded in the upper 160 bits of `userOp.nonce` (`nonce >> 96`).
    ///      If those bits are zero, the account's `defaultValidator` is used.
    function validateUserOp(
        PackedUserOperation calldata userOp,
        bytes32 userOpHash,
        uint256 missingAccountFunds
    ) external override onlyEntryPoint returns (uint256 validationData) {
        AccountStorage storage s = _getStorage();

        address validator = address(uint160(userOp.nonce >> 96));
        if (validator == address(0)) {
            validator = s.defaultValidator;
        }

        if (validator == address(0) || !s.validators[validator]) {
            validationData = ValidationDataLib.SIG_VALIDATION_FAILED;
        } else {
            validationData = IValidator(validator).validateUserOp(userOp, userOpHash);
        }

        if (missingAccountFunds > 0) {
            (bool ok, ) = payable(ENTRY_POINT).call{ value: missingAccountFunds }("");
            // Per ERC-4337 spec, EntryPoint validates prefund; ignore failure here.
            (ok);
        }
    }

    // -------------------------------------------------------------------------
    // ERC-1271 Signature Verification
    // -------------------------------------------------------------------------

    /// @notice Delegates ERC-1271 signature checks to an installed ERC-7579 Validator.
    /// @dev If the first 20 bytes of `signature` match an installed validator, that validator
    ///      receives `signature[20:]`. Otherwise, `defaultValidator` receives the full `signature`.
    function isValidSignature(
        bytes32 hash,
        bytes calldata signature
    ) external view override returns (bytes4 magicValue) {
        AccountStorage storage s = _getStorage();

        if (signature.length >= 20) {
            address maybeValidator = address(bytes20(signature[0:20]));
            if (s.validators[maybeValidator]) {
                return IValidator(maybeValidator).isValidSignatureWithSender(msg.sender, hash, signature[20:]);
            }
        }

        address validator = s.defaultValidator;
        if (validator == address(0) || !s.validators[validator]) {
            return ERC1271_INVALID;
        }
        return IValidator(validator).isValidSignatureWithSender(msg.sender, hash, signature);
    }

    // -------------------------------------------------------------------------
    // ERC-7579 Execution
    // -------------------------------------------------------------------------

    /// @notice Executes single, batch, or delegatecall operations per ERC-7579.
    function execute(
        ModeCode mode,
        bytes calldata executionCalldata
    ) external payable override onlyEntryPointOrSelf withGlobalHook {
        _executeMode(mode, executionCalldata);
    }

    /// @notice Allows an installed ERC-7579 Executor module to execute actions on behalf of the account.
    function executeFromExecutor(
        ModeCode mode,
        bytes calldata executionCalldata
    ) external payable override onlyExecutor withGlobalHook returns (bytes[] memory returnData) {
        return _executeMode(mode, executionCalldata);
    }

    // -------------------------------------------------------------------------
    // ERC-7579 Module Management
    // -------------------------------------------------------------------------

    function installModule(
        uint256 moduleTypeId,
        address module,
        bytes calldata initData
    ) external payable override onlyEntryPointOrSelf withGlobalHook {
        AccountStorage storage s = _getStorage();
        _installModuleInternal(s, moduleTypeId, module, initData);
    }

    function uninstallModule(
        uint256 moduleTypeId,
        address module,
        bytes calldata deInitData
    ) external payable override onlyEntryPointOrSelf withGlobalHook {
        AccountStorage storage s = _getStorage();
        if (module == address(0)) revert InvalidModuleAddress();

        if (moduleTypeId == MODULE_TYPE_VALIDATOR) {
            if (!s.validators[module]) revert ModuleNotInstalled(moduleTypeId, module);
            s.validators[module] = false;
            if (s.defaultValidator == module) {
                s.defaultValidator = address(0);
            }
            IModule(module).onUninstall(deInitData);
        } else if (moduleTypeId == MODULE_TYPE_EXECUTOR) {
            if (!s.executors[module]) revert ModuleNotInstalled(moduleTypeId, module);
            s.executors[module] = false;
            IModule(module).onUninstall(deInitData);
        } else if (moduleTypeId == MODULE_TYPE_FALLBACK) {
            (bytes4 selector, bytes memory moduleDeInitData) = abi.decode(deInitData, (bytes4, bytes));
            if (s.fallbacks[selector].handler != module) {
                revert ModuleNotInstalled(moduleTypeId, module);
            }
            delete s.fallbacks[selector];
            IModule(module).onUninstall(moduleDeInitData);
        } else if (moduleTypeId == MODULE_TYPE_HOOK) {
            if (s.globalHook != module) revert ModuleNotInstalled(moduleTypeId, module);
            s.globalHook = address(0);
            IModule(module).onUninstall(deInitData);
        } else {
            revert UnsupportedModuleType(moduleTypeId);
        }

        emit ModuleUninstalled(moduleTypeId, module);
    }

    function setDefaultValidator(address newValidator) external payable onlyEntryPointOrSelf withGlobalHook {
        AccountStorage storage s = _getStorage();
        if (!s.validators[newValidator]) revert ModuleNotInstalled(MODULE_TYPE_VALIDATOR, newValidator);
        address prev = s.defaultValidator;
        s.defaultValidator = newValidator;
        emit DefaultValidatorUpdated(prev, newValidator);
    }

    function isModuleInstalled(
        uint256 moduleTypeId,
        address module,
        bytes calldata additionalContext
    ) external view override returns (bool) {
        AccountStorage storage s = _getStorage();
        if (moduleTypeId == MODULE_TYPE_VALIDATOR) {
            return s.validators[module];
        } else if (moduleTypeId == MODULE_TYPE_EXECUTOR) {
            return s.executors[module];
        } else if (moduleTypeId == MODULE_TYPE_FALLBACK) {
            if (additionalContext.length < 4) return false;
            bytes4 selector = bytes4(additionalContext[0:4]);
            return s.fallbacks[selector].handler == module;
        } else if (moduleTypeId == MODULE_TYPE_HOOK) {
            return s.globalHook == module;
        }
        return false;
    }

    // -------------------------------------------------------------------------
    // ERC-7579 Account Introspection
    // -------------------------------------------------------------------------

    function accountId() external pure override returns (string memory) {
        return "agentflow.ink.modular-account.v1.0.0";
    }

    function supportsExecutionMode(ModeCode encodedMode) external pure override returns (bool) {
        (CallType callType, ExecType execType, , ) = encodedMode.decode();
        bool validCall = ModeLib.eqCallType(callType, ModeLib.CALLTYPE_SINGLE) ||
            ModeLib.eqCallType(callType, ModeLib.CALLTYPE_BATCH) ||
            ModeLib.eqCallType(callType, ModeLib.CALLTYPE_DELEGATECALL);
        bool validExec = ModeLib.eqExecType(execType, ModeLib.EXECTYPE_DEFAULT) ||
            ModeLib.eqExecType(execType, ModeLib.EXECTYPE_TRY);
        return validCall && validExec;
    }

    function supportsModule(uint256 moduleTypeId) external pure override returns (bool) {
        return
            moduleTypeId == MODULE_TYPE_VALIDATOR ||
            moduleTypeId == MODULE_TYPE_EXECUTOR ||
            moduleTypeId == MODULE_TYPE_FALLBACK ||
            moduleTypeId == MODULE_TYPE_HOOK;
    }

    function getDefaultValidator() external view returns (address) {
        return _getStorage().defaultValidator;
    }

    function getGlobalHook() external view returns (address) {
        return _getStorage().globalHook;
    }

    function getFallbackHandler(bytes4 selector) external view returns (address handler, CallType callType) {
        FallbackHandlerConfig storage cfg = _getStorage().fallbacks[selector];
        return (cfg.handler, cfg.callType);
    }

    function isAccountInitialized() external view returns (bool) {
        return _getStorage().initialized;
    }

    // -------------------------------------------------------------------------
    // ERC-7579 Fallback Routing (Type 3 Modules) & ETH Receive
    // -------------------------------------------------------------------------

    receive() external payable {}

    fallback() external payable {
        AccountStorage storage s = _getStorage();
        FallbackHandlerConfig storage cfg = s.fallbacks[msg.sig];
        address handler = cfg.handler;
        if (handler == address(0)) revert FallbackHandlerNotFound(msg.sig);

        // Append msg.sender per ERC-2771 so the fallback module knows the original caller
        bytes memory forwardedData = abi.encodePacked(msg.data, msg.sender);
        bool ok;
        bytes memory ret;

        if (ModeLib.eqCallType(cfg.callType, ModeLib.CALLTYPE_STATIC)) {
            (ok, ret) = handler.staticcall(forwardedData);
        } else {
            address hook = s.globalHook;
            bytes memory hookData;
            if (hook != address(0)) {
                hookData = IHook(hook).preCheck(msg.sender, msg.value, msg.data);
            }
            (ok, ret) = handler.call{ value: msg.value }(forwardedData);
            if (hook != address(0)) {
                IHook(hook).postCheck(hookData);
            }
        }

        assembly {
            if iszero(ok) {
                revert(add(ret, 0x20), mload(ret))
            }
            return(add(ret, 0x20), mload(ret))
        }
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _getStorage() private pure returns (AccountStorage storage s) {
        assembly {
            s.slot := ACCOUNT_STORAGE_SLOT
        }
    }

    function _installModuleInternal(
        AccountStorage storage s,
        uint256 moduleTypeId,
        address module,
        bytes calldata initData
    ) private {
        if (module == address(0)) revert InvalidModuleAddress();

        if (moduleTypeId == MODULE_TYPE_VALIDATOR) {
            _installValidator(s, module, initData);
        } else if (moduleTypeId == MODULE_TYPE_EXECUTOR) {
            if (!IModule(module).isModuleType(MODULE_TYPE_EXECUTOR)) {
                revert ModuleTypeMismatch(module, MODULE_TYPE_EXECUTOR);
            }
            if (s.executors[module]) revert ModuleAlreadyInstalled(MODULE_TYPE_EXECUTOR, module);
            s.executors[module] = true;
            IModule(module).onInstall(initData);
        } else if (moduleTypeId == MODULE_TYPE_FALLBACK) {
            if (!IModule(module).isModuleType(MODULE_TYPE_FALLBACK)) {
                revert ModuleTypeMismatch(module, MODULE_TYPE_FALLBACK);
            }
            (bytes4 selector, CallType callType, bytes memory moduleInitData) = abi.decode(
                initData,
                (bytes4, CallType, bytes)
            );
            if (
                !ModeLib.eqCallType(callType, ModeLib.CALLTYPE_SINGLE) &&
                !ModeLib.eqCallType(callType, ModeLib.CALLTYPE_STATIC)
            ) {
                revert UnsupportedCallType(callType);
            }
            s.fallbacks[selector] = FallbackHandlerConfig({ handler: module, callType: callType });
            IModule(module).onInstall(moduleInitData);
        } else if (moduleTypeId == MODULE_TYPE_HOOK) {
            _installHook(s, module, initData);
        } else {
            revert UnsupportedModuleType(moduleTypeId);
        }

        emit ModuleInstalled(moduleTypeId, module);
    }

    function _installValidator(AccountStorage storage s, address module, bytes calldata initData) private {
        if (!IModule(module).isModuleType(MODULE_TYPE_VALIDATOR)) {
            revert ModuleTypeMismatch(module, MODULE_TYPE_VALIDATOR);
        }
        if (s.validators[module]) revert ModuleAlreadyInstalled(MODULE_TYPE_VALIDATOR, module);
        s.validators[module] = true;
        IModule(module).onInstall(initData);
    }

    function _installHook(AccountStorage storage s, address module, bytes calldata initData) private {
        if (!IModule(module).isModuleType(MODULE_TYPE_HOOK)) {
            revert ModuleTypeMismatch(module, MODULE_TYPE_HOOK);
        }
        if (s.globalHook != address(0)) revert HookAlreadyInstalled(s.globalHook);
        s.globalHook = module;
        IModule(module).onInstall(initData);
    }

    function _executeMode(
        ModeCode mode,
        bytes calldata executionCalldata
    ) private returns (bytes[] memory results) {
        (CallType callType, ExecType execType, , ) = mode.decode();
        bool isTry = ModeLib.eqExecType(execType, ModeLib.EXECTYPE_TRY);
        if (!isTry && !ModeLib.eqExecType(execType, ModeLib.EXECTYPE_DEFAULT)) {
            revert UnsupportedExecType(execType);
        }

        if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_SINGLE)) {
            (address target, uint256 value, bytes calldata data) = ExecutionLib.decodeSingle(executionCalldata);
            results = new bytes[](1);
            (bool ok, bytes memory ret) = target.call{ value: value }(data);
            if (!ok) {
                if (isTry) {
                    emit TryExecuteUnsuccessful(0, ret);
                } else {
                    _bubbleRevert(ret);
                }
            }
            results[0] = ret;
        } else if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_BATCH)) {
            Execution[] memory execs = ExecutionLib.decodeBatch(executionCalldata);
            uint256 len = execs.length;
            results = new bytes[](len);
            for (uint256 i = 0; i < len; ++i) {
                (bool ok, bytes memory ret) = execs[i].target.call{ value: execs[i].value }(execs[i].callData);
                if (!ok) {
                    if (isTry) {
                        emit TryExecuteUnsuccessful(i, ret);
                    } else {
                        _bubbleRevert(ret);
                    }
                }
                results[i] = ret;
            }
        } else if (ModeLib.eqCallType(callType, ModeLib.CALLTYPE_DELEGATECALL)) {
            (address delegate, bytes calldata data) = ExecutionLib.decodeDelegate(executionCalldata);
            results = new bytes[](1);
            (bool ok, bytes memory ret) = delegate.delegatecall(data);
            if (!ok) {
                if (isTry) {
                    emit TryExecuteUnsuccessful(0, ret);
                } else {
                    _bubbleRevert(ret);
                }
            }
            results[0] = ret;
        } else {
            revert UnsupportedCallType(callType);
        }
    }

    function _bubbleRevert(bytes memory returnData) private pure {
        if (returnData.length > 0) {
            assembly {
                revert(add(returnData, 0x20), mload(returnData))
            }
        }
        revert ExecutionFailed(returnData);
    }
}
