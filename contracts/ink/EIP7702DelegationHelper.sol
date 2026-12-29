// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { AgentFlowAccount } from "../core/AgentFlowAccount.sol";
import {
    MODULE_TYPE_EXECUTOR,
    MODULE_TYPE_FALLBACK,
    MODULE_TYPE_HOOK,
    MODULE_TYPE_VALIDATOR
} from "../interfaces/IERC7579Modules.sol";
import { ECDSALib } from "../libraries/ECDSALib.sol";
import { InkConstants } from "../libraries/InkConstants.sol";

/// @title EIP7702DelegationHelper
/// @notice Utilities for EIP-7702 EOA-to-AgentFlowAccount delegation on Ink L2 (Mainnet 57073 / Sepolia 763373).
/// @dev Provides:
///      1. Detection & parsing of EIP-7702 delegation designators (`0xef0100 || address`, 23 bytes).
///      2. Verification of EIP-7702 authorization signatures (`MAGIC = 0x05`).
///      3. Calldata builders for atomic ERC-7579 module bootstrap on an upgraded EOA.
contract EIP7702DelegationHelper {
    bytes1 public constant EIP7702_MAGIC = 0x05;
    bytes3 public constant DELEGATION_PREFIX = 0xef0100;

    /// @notice Inspects an EOA's code on-chain to determine whether it has an active EIP-7702 delegation designator.
    function getDelegatedImplementation(address eoa) public view returns (bool isDelegated, address implementation) {
        bytes memory code = eoa.code;
        if (code.length != 23) {
            return (false, address(0));
        }
        bytes3 prefix;
        address target;
        assembly {
            prefix := mload(add(code, 0x20))
            target := shr(96, mload(add(code, 0x23)))
        }
        if (prefix != DELEGATION_PREFIX) {
            return (false, address(0));
        }
        return (true, target);
    }

    /// @notice Checks whether an EOA is currently delegated to `expectedImplementation`.
    function isDelegatedToAgentFlow(
        address eoa,
        address expectedImplementation
    ) external view returns (bool) {
        (bool isDelegated, address impl) = getDelegatedImplementation(eoa);
        return isDelegated && impl == expectedImplementation;
    }

    /// @notice Computes the EIP-7702 authorization signing digest:
    ///         `keccak256(0x05 || rlp([chainId, implementation, nonce]))`.
    function computeAuthorizationDigest(
        uint256 chainId,
        address implementation,
        uint64 nonce
    ) public pure returns (bytes32) {
        bytes memory encodedChainId = _rlpEncodeUint(chainId);
        bytes memory encodedAddr = _rlpEncodeAddress(implementation);
        bytes memory encodedNonce = _rlpEncodeUint(nonce);

        bytes memory payload = abi.encodePacked(encodedChainId, encodedAddr, encodedNonce);
        bytes memory rlpList = _rlpWrapList(payload);

        return keccak256(abi.encodePacked(EIP7702_MAGIC, rlpList));
    }

    /// @notice Recovers the EOA authority that signed an EIP-7702 authorization tuple.
    function recoverAuthorizationSigner(
        uint256 chainId,
        address implementation,
        uint64 nonce,
        bytes calldata signature
    ) external pure returns (address authority, bool valid) {
        bytes32 digest = computeAuthorizationDigest(chainId, implementation, nonce);
        return ECDSALib.tryRecoverCalldata(digest, signature);
    }

    /// @notice Builds the atomic `initializeWithModules(...)` calldata an EIP-7702 upgraded EOA
    ///         executes in its first Type-4 transaction to install all 4 ERC-7579 module types.
    function buildFullBootstrapCalldata(
        address ecdsaValidator,
        bytes calldata ecdsaInitData,
        address smartSessionsValidator,
        bytes calldata smartSessionsInitData,
        address liquidityGasExecutor,
        bytes calldata executorInitData,
        address callbackFallback,
        bytes calldata fallbackInitData,
        address spendingLimitHook,
        bytes calldata hookInitData
    ) external pure returns (bytes memory) {
        AgentFlowAccount.ModuleInitSpec[] memory specs = new AgentFlowAccount.ModuleInitSpec[](4);
        specs[0] = AgentFlowAccount.ModuleInitSpec({
            moduleTypeId: MODULE_TYPE_VALIDATOR,
            module: smartSessionsValidator,
            initData: smartSessionsInitData
        });
        specs[1] = AgentFlowAccount.ModuleInitSpec({
            moduleTypeId: MODULE_TYPE_EXECUTOR,
            module: liquidityGasExecutor,
            initData: executorInitData
        });
        specs[2] = AgentFlowAccount.ModuleInitSpec({
            moduleTypeId: MODULE_TYPE_FALLBACK,
            module: callbackFallback,
            initData: fallbackInitData
        });
        specs[3] = AgentFlowAccount.ModuleInitSpec({
            moduleTypeId: MODULE_TYPE_HOOK,
            module: spendingLimitHook,
            initData: hookInitData
        });

        return
            abi.encodeWithSelector(
                AgentFlowAccount.initializeWithModules.selector,
                ecdsaValidator,
                ecdsaInitData,
                specs
            );
    }

    function inkReferenceSimple7702Delegate() external pure returns (address) {
        return InkConstants.INK_SIMPLE_7702_DELEGATE;
    }

    // -------------------------------------------------------------------------
    // Minimal Canonical RLP Encoder for EIP-7702 Tuple [chainId, address, nonce]
    // -------------------------------------------------------------------------

    function _rlpEncodeAddress(address addr) private pure returns (bytes memory) {
        // 20-byte string prefix is 0x80 + 20 = 0x94
        return abi.encodePacked(bytes1(0x94), addr);
    }

    function _rlpEncodeUint(uint256 value) private pure returns (bytes memory) {
        if (value == 0) {
            return hex"80";
        }
        if (value < 0x80) {
            return abi.encodePacked(bytes1(uint8(value)));
        }
        bytes memory stripped = _toMinimalBigEndian(value);
        return abi.encodePacked(bytes1(uint8(0x80 + stripped.length)), stripped);
    }

    function _rlpWrapList(bytes memory payload) private pure returns (bytes memory) {
        uint256 len = payload.length;
        if (len < 56) {
            return abi.encodePacked(bytes1(uint8(0xc0 + len)), payload);
        }
        bytes memory lenBytes = _toMinimalBigEndian(len);
        return abi.encodePacked(bytes1(uint8(0xf7 + lenBytes.length)), lenBytes, payload);
    }

    function _toMinimalBigEndian(uint256 value) private pure returns (bytes memory) {
        uint256 temp = value;
        uint256 length = 0;
        while (temp != 0) {
            length++;
            temp >>= 8;
        }
        bytes memory out = new bytes(length);
        for (uint256 i = length; i > 0; --i) {
            out[i - 1] = bytes1(uint8(value & 0xff));
            value >>= 8;
        }
        return out;
    }
}
