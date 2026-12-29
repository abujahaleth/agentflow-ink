// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../interfaces/IERC20.sol";
import { IERC165, IERC7802 } from "../interfaces/IERC7802.sol";
import { InkConstants } from "../libraries/InkConstants.sol";

/// @title AgentFlowSuperchainERC20
/// @notice OP Stack SuperchainERC20 (ERC-20 + ERC-7802) token ready for Ink Mainnet (57073) & Ink Sepolia (763373).
/// @dev Enforces `onlySuperchainTokenBridge` (canonical predeploy 0x4200000000000000000000000000000000000028
///      on Ink L2, or configurable bridge address for local testing) on `crosschainMint` and `crosschainBurn`.
contract AgentFlowSuperchainERC20 is IERC20, IERC7802 {
    string private _name;
    string private _symbol;
    uint8 private immutable _decimals;

    address public immutable SUPERCHAIN_TOKEN_BRIDGE;
    address public owner;

    uint256 private _totalSupply;
    mapping(address => uint256) private _balances;
    mapping(address => mapping(address => uint256)) private _allowances;

    error UnauthorizedBridge(address caller);
    error UnauthorizedOwner(address caller);
    error ZeroAddress();
    error InsufficientBalance(address account, uint256 available, uint256 required);
    error InsufficientAllowance(address spender, uint256 available, uint256 required);

    modifier onlySuperchainTokenBridge() {
        if (msg.sender != SUPERCHAIN_TOKEN_BRIDGE) revert UnauthorizedBridge(msg.sender);
        _;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedOwner(msg.sender);
        _;
    }

    /// @param name_ Token name (e.g., "AgentFlow USD")
    /// @param symbol_ Token symbol (e.g., "afUSD")
    /// @param decimals_ Token decimals (e.g., 6 for stablecoins, 18 for governance/utility)
    /// @param superchainBridge_ Pass address(0) to default to Ink's canonical 0x4200000000000000000000000000000000000028
    constructor(
        string memory name_,
        string memory symbol_,
        uint8 decimals_,
        address superchainBridge_
    ) {
        _name = name_;
        _symbol = symbol_;
        _decimals = decimals_;
        owner = msg.sender;
        SUPERCHAIN_TOKEN_BRIDGE = superchainBridge_ == address(0)
            ? InkConstants.SUPERCHAIN_TOKEN_BRIDGE
            : superchainBridge_;
    }

    // -------------------------------------------------------------------------
    // ERC-20 Metadata & Views
    // -------------------------------------------------------------------------

    function name() external view override returns (string memory) {
        return _name;
    }

    function symbol() external view override returns (string memory) {
        return _symbol;
    }

    function decimals() external view override returns (uint8) {
        return _decimals;
    }

    function totalSupply() external view override returns (uint256) {
        return _totalSupply;
    }

    function balanceOf(address account) external view override returns (uint256) {
        return _balances[account];
    }

    function allowance(address account, address spender) external view override returns (uint256) {
        return _allowances[account][spender];
    }

    // -------------------------------------------------------------------------
    // ERC-20 Core Actions
    // -------------------------------------------------------------------------

    function transfer(address to, uint256 value) external override returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external override returns (bool) {
        if (spender == address(0)) revert ZeroAddress();
        _allowances[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external override returns (bool) {
        uint256 currentAllowance = _allowances[from][msg.sender];
        if (currentAllowance != type(uint256).max) {
            if (currentAllowance < value) {
                revert InsufficientAllowance(msg.sender, currentAllowance, value);
            }
            unchecked {
                _allowances[from][msg.sender] = currentAllowance - value;
            }
        }
        _transfer(from, to, value);
        return true;
    }

    /// @notice Initial liquidity minting on the home chain (owner only)
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    // -------------------------------------------------------------------------
    // ERC-7802 SuperchainERC20 Interop
    // -------------------------------------------------------------------------

    function crosschainMint(address _to, uint256 _amount) external override onlySuperchainTokenBridge {
        _mint(_to, _amount);
        emit CrosschainMint(_to, _amount, msg.sender);
    }

    function crosschainBurn(address _from, uint256 _amount) external override onlySuperchainTokenBridge {
        _burn(_from, _amount);
        emit CrosschainBurn(_from, _amount, msg.sender);
    }

    // -------------------------------------------------------------------------
    // ERC-165 Interface Introspection
    // -------------------------------------------------------------------------

    function supportsInterface(bytes4 interfaceId) external pure override returns (bool) {
        return
            interfaceId == type(IERC7802).interfaceId ||
            interfaceId == type(IERC20).interfaceId ||
            interfaceId == type(IERC165).interfaceId;
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _transfer(address from, address to, uint256 value) internal {
        if (from == address(0) || to == address(0)) revert ZeroAddress();
        uint256 bal = _balances[from];
        if (bal < value) revert InsufficientBalance(from, bal, value);
        unchecked {
            _balances[from] = bal - value;
            _balances[to] += value;
        }
        emit Transfer(from, to, value);
    }

    function _mint(address to, uint256 amount) internal {
        if (to == address(0)) revert ZeroAddress();
        _totalSupply += amount;
        unchecked {
            _balances[to] += amount;
        }
        emit Transfer(address(0), to, amount);
    }

    function _burn(address from, uint256 amount) internal {
        if (from == address(0)) revert ZeroAddress();
        uint256 bal = _balances[from];
        if (bal < amount) revert InsufficientBalance(from, bal, amount);
        unchecked {
            _balances[from] = bal - amount;
            _totalSupply -= amount;
        }
        emit Transfer(from, address(0), amount);
    }
}
