// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IFallback, MODULE_TYPE_FALLBACK } from "../../interfaces/IERC7579Modules.sol";

/// @title AgentCallbackFallback
/// @notice ERC-7579 Type 3 Fallback module handling token receiver callbacks (ERC-721, ERC-1155),
///         ERC-165 introspection, and ERC-2771 sender-aware agent metadata queries.
contract AgentCallbackFallback is IFallback {
    mapping(address account => bool) private _initialized;
    mapping(address account => string) private _agentProfiles;

    event AgentProfileUpdated(address indexed account, string profileUri);
    event CallbackReceived(address indexed account, address indexed originalCaller, bytes4 indexed selector);

    function onInstall(bytes calldata data) external override {
        _initialized[msg.sender] = true;
        if (data.length > 0) {
            string memory uri = abi.decode(data, (string));
            _agentProfiles[msg.sender] = uri;
            emit AgentProfileUpdated(msg.sender, uri);
        }
    }

    function onUninstall(bytes calldata) external override {
        delete _agentProfiles[msg.sender];
        _initialized[msg.sender] = false;
    }

    function isModuleType(uint256 moduleTypeId) external pure override returns (bool) {
        return moduleTypeId == MODULE_TYPE_FALLBACK;
    }

    function isInitialized(address smartAccount) external view override returns (bool) {
        return _initialized[smartAccount];
    }

    /// @notice ERC-721 safeTransferFrom callback
    function onERC721Received(address, address, uint256, bytes calldata) external returns (bytes4) {
        emit CallbackReceived(msg.sender, _extractERC2771Sender(), this.onERC721Received.selector);
        return this.onERC721Received.selector;
    }

    /// @notice ERC-1155 single safeTransferFrom callback
    function onERC1155Received(address, address, uint256, uint256, bytes calldata) external returns (bytes4) {
        emit CallbackReceived(msg.sender, _extractERC2771Sender(), this.onERC1155Received.selector);
        return this.onERC1155Received.selector;
    }

    /// @notice ERC-1155 batch safeBatchTransferFrom callback
    function onERC1155BatchReceived(
        address,
        address,
        uint256[] calldata,
        uint256[] calldata,
        bytes calldata
    ) external returns (bytes4) {
        emit CallbackReceived(msg.sender, _extractERC2771Sender(), this.onERC1155BatchReceived.selector);
        return this.onERC1155BatchReceived.selector;
    }

    /// @notice Returns the agent's profile metadata URI & the ERC-2771 original caller
    function getAgentProfile() external view returns (string memory profileUri, address originalCaller) {
        return (_agentProfiles[msg.sender], _extractERC2771Sender());
    }

    /// @dev AgentFlowAccount appends the 20-byte original msg.sender per ERC-2771
    function _extractERC2771Sender() internal pure returns (address sender) {
        if (msg.data.length >= 20) {
            assembly {
                sender := shr(96, calldataload(sub(calldatasize(), 20)))
            }
        }
    }
}
