// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { AgentFlowAccount } from "./AgentFlowAccount.sol";

/// @notice Minimal ERC-1967-style immutable proxy pointing to the AgentFlowAccount singleton
contract AgentFlowProxy {
    address internal immutable IMPLEMENTATION;

    constructor(address implementation_) {
        require(implementation_ != address(0), "AgentFlowProxy: zero impl");
        IMPLEMENTATION = implementation_;
    }

    receive() external payable {}

    fallback() external payable {
        address impl = IMPLEMENTATION;
        assembly {
            calldatacopy(0, 0, calldatasize())
            let result := delegatecall(gas(), impl, 0, calldatasize(), 0, 0)
            returndatacopy(0, 0, returndatasize())
            switch result
            case 0 {
                revert(0, returndatasize())
            }
            default {
                return(0, returndatasize())
            }
        }
    }
}

/// @title AgentFlowAccountFactory
/// @notice Deterministic CREATE2 factory for counterfactual ERC-7579 AgentFlow accounts on Ink L2.
contract AgentFlowAccountFactory {
    address public immutable ACCOUNT_IMPLEMENTATION;

    event AccountCreated(address indexed account, bytes32 indexed salt, address indexed defaultValidator);

    constructor(address accountImplementation_) {
        require(accountImplementation_ != address(0), "AgentFlowFactory: zero impl");
        ACCOUNT_IMPLEMENTATION = accountImplementation_;
    }

    /// @notice Deploys (or returns if already deployed) a deterministic AgentFlowAccount proxy
    ///         and atomically initializes it with its initial modules.
    function createAccount(
        bytes32 salt,
        address defaultValidator,
        bytes calldata defaultValidatorInitData,
        AgentFlowAccount.ModuleInitSpec[] calldata additionalModules
    ) external returns (address account) {
        bytes32 finalSalt = _computeSalt(salt, defaultValidator, defaultValidatorInitData);
        account = getAddress(salt, defaultValidator, defaultValidatorInitData);

        if (account.code.length > 0) {
            return account;
        }

        AgentFlowProxy proxy = new AgentFlowProxy{ salt: finalSalt }(ACCOUNT_IMPLEMENTATION);
        account = address(proxy);

        AgentFlowAccount(payable(account)).initializeWithModules(
            defaultValidator,
            defaultValidatorInitData,
            additionalModules
        );

        emit AccountCreated(account, salt, defaultValidator);
    }

    function getAddress(
        bytes32 salt,
        address defaultValidator,
        bytes calldata defaultValidatorInitData
    ) public view returns (address) {
        bytes32 finalSalt = _computeSalt(salt, defaultValidator, defaultValidatorInitData);
        bytes32 initCodeHash = keccak256(
            abi.encodePacked(type(AgentFlowProxy).creationCode, abi.encode(ACCOUNT_IMPLEMENTATION))
        );
        return
            address(
                uint160(
                    uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), finalSalt, initCodeHash)))
                )
            );
    }

    function _computeSalt(
        bytes32 salt,
        address defaultValidator,
        bytes calldata defaultValidatorInitData
    ) private pure returns (bytes32) {
        return keccak256(abi.encode(salt, defaultValidator, keccak256(defaultValidatorInitData)));
    }
}
