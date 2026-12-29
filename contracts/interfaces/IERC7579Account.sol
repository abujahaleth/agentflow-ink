// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { ModeCode } from "../libraries/ModeLib.sol";

/// @notice Single execution payload in ERC-7579
struct Execution {
    address target;
    uint256 value;
    bytes callData;
}

/// @notice ERC-7579 Minimal Modular Smart Account interface
interface IERC7579Account {
    event ModuleInstalled(uint256 moduleTypeId, address module);
    event ModuleUninstalled(uint256 moduleTypeId, address module);
    event TryExecuteUnsuccessful(uint256 batchExecutionIndex, bytes result);

    function execute(ModeCode mode, bytes calldata executionCalldata) external payable;

    function executeFromExecutor(
        ModeCode mode,
        bytes calldata executionCalldata
    ) external payable returns (bytes[] memory returnData);

    function accountId() external view returns (string memory accountImplementationId);

    function supportsExecutionMode(ModeCode encodedMode) external view returns (bool);

    function supportsModule(uint256 moduleTypeId) external view returns (bool);

    function installModule(
        uint256 moduleTypeId,
        address module,
        bytes calldata initData
    ) external payable;

    function uninstallModule(
        uint256 moduleTypeId,
        address module,
        bytes calldata deInitData
    ) external payable;

    function isModuleInstalled(
        uint256 moduleTypeId,
        address module,
        bytes calldata additionalContext
    ) external view returns (bool);
}
