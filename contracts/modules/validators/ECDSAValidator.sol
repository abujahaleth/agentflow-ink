// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { PackedUserOperation, ValidationDataLib } from "../../interfaces/IERC4337.sol";
import { IValidator, MODULE_TYPE_VALIDATOR } from "../../interfaces/IERC7579Modules.sol";
import { ECDSALib } from "../../libraries/ECDSALib.sol";

/// @title ECDSAValidator
/// @notice ERC-7579 Type 1 Owner ECDSA Validator supporting both CREATE2 Smart Accounts
///         and EIP-7702 upgraded EOAs (where the owner can be the EOA itself).
contract ECDSAValidator is IValidator {
    bytes4 internal constant ERC1271_MAGIC_VALUE = 0x1626ba7e;
    bytes4 internal constant ERC1271_INVALID = 0xffffffff;

    mapping(address account => address owner) public owners;

    event OwnerRegistered(address indexed account, address indexed owner);
    event OwnerRemoved(address indexed account, address indexed previousOwner);

    error InvalidOwner();

    function onInstall(bytes calldata data) external override {
        address owner;
        if (data.length == 20) {
            owner = address(bytes20(data[0:20]));
        } else if (data.length == 32) {
            owner = abi.decode(data, (address));
        } else if (data.length == 0) {
            // EIP-7702 convenience: default owner to the EOA itself
            owner = msg.sender;
        } else {
            revert InvalidOwner();
        }
        if (owner == address(0)) revert InvalidOwner();

        owners[msg.sender] = owner;
        emit OwnerRegistered(msg.sender, owner);
    }

    function onUninstall(bytes calldata) external override {
        address prev = owners[msg.sender];
        delete owners[msg.sender];
        emit OwnerRemoved(msg.sender, prev);
    }

    function isModuleType(uint256 moduleTypeId) external pure override returns (bool) {
        return moduleTypeId == MODULE_TYPE_VALIDATOR;
    }

    function isInitialized(address smartAccount) external view override returns (bool) {
        return owners[smartAccount] != address(0);
    }

    function validateUserOp(
        PackedUserOperation calldata userOp,
        bytes32 userOpHash
    ) external view override returns (uint256) {
        address owner = owners[msg.sender];
        if (owner == address(0)) {
            return ValidationDataLib.SIG_VALIDATION_FAILED;
        }

        // Accept either raw userOpHash signature or EIP-191 ethSignedMessageHash signature
        (address signer, bool valid) = ECDSALib.tryRecoverCalldata(userOpHash, userOp.signature);
        if (valid && signer == owner) {
            return ValidationDataLib.SIG_VALIDATION_SUCCESS;
        }

        bytes32 ethHash = ECDSALib.toEthSignedMessageHash(userOpHash);
        (signer, valid) = ECDSALib.tryRecoverCalldata(ethHash, userOp.signature);
        if (valid && signer == owner) {
            return ValidationDataLib.SIG_VALIDATION_SUCCESS;
        }

        return ValidationDataLib.SIG_VALIDATION_FAILED;
    }

    function isValidSignatureWithSender(
        address,
        bytes32 hash,
        bytes calldata signature
    ) external view override returns (bytes4) {
        address owner = owners[msg.sender];
        if (owner == address(0)) return ERC1271_INVALID;

        (address signer, bool valid) = ECDSALib.tryRecoverCalldata(hash, signature);
        if (valid && signer == owner) {
            return ERC1271_MAGIC_VALUE;
        }

        bytes32 ethHash = ECDSALib.toEthSignedMessageHash(hash);
        (signer, valid) = ECDSALib.tryRecoverCalldata(ethHash, signature);
        if (valid && signer == owner) {
            return ERC1271_MAGIC_VALUE;
        }

        return ERC1271_INVALID;
    }
}
