// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../interfaces/IERC20.sol";

/// @notice Shared interface for querying & updating volume-based protocol fee tiers
interface IFeeTierManager {
    function getEffectiveFeeBps(address account, uint8 actionType) external view returns (uint16);
    function recordVolume(address account, address token, uint256 amount) external;
}

/// @title AgentFlowFeeTierManager
/// @notice Low-margin, volume-tiered ("sürümden kazanma") protocol fee engine shared across
///         AgentDeFiExecutor and LiquidityGasExecutor to maximize autonomous bot volume & retention.
/// @dev Default tiers (normalized to 6-decimal USD-equivalent units):
///      - Tier 0 (Standard, $0+):        Swap 8 bps (0.08%) | Vault 5 bps (0.05%) | Liquidity/Bridge 5 bps (0.05%)
///      - Tier 1 (Pro Bot, $50,000+):    Swap 5 bps (0.05%) | Vault 3 bps (0.03%) | Liquidity/Bridge 3 bps (0.03%)
///      - Tier 2 (Whale Bot, $500,000+): Swap 2 bps (0.02%) | Vault 1 bp  (0.01%) | Liquidity/Bridge 1 bp  (0.01%)
contract AgentFlowFeeTierManager is IFeeTierManager {
    uint8 public constant ACTION_SWAP = 0;
    uint8 public constant ACTION_VAULT = 1;
    uint8 public constant ACTION_LIQUIDITY = 2;

    uint16 public constant MAX_FEE_BPS = 500; // 5.00% absolute hard ceiling

    struct FeeTier {
        uint256 minVolume;        // Minimum cumulative 6-decimal volume to unlock this tier
        uint16 swapFeeBps;        // DeFi DEX swap fee in bps
        uint16 vaultFeeBps;       // Yield vault deposit fee in bps
        uint16 liquidityFeeBps;   // Rebalance & Superchain bridge fee in bps
    }

    struct CustomFeeOverride {
        bool enabled;
        uint16 swapFeeBps;
        uint16 vaultFeeBps;
        uint16 liquidityFeeBps;
    }

    address public owner;
    FeeTier[] private _tiers;

    mapping(address module => bool) public authorizedRecorders;
    mapping(address account => uint256) public accountVolume; // Cumulative 6-decimal normalized volume
    mapping(address account => CustomFeeOverride) public customOverrides;

    error UnauthorizedOwner(address caller);
    error UnauthorizedRecorder(address caller);
    error InvalidTierConfig();
    error FeeTooHigh(uint16 attemptedBps, uint16 maxBps);
    error InvalidActionType(uint8 actionType);

    event RecorderAuthorized(address indexed recorder, bool authorized);
    event TiersUpdated(uint256 tierCount);
    event CustomOverrideUpdated(
        address indexed account,
        bool enabled,
        uint16 swapFeeBps,
        uint16 vaultFeeBps,
        uint16 liquidityFeeBps
    );
    event VolumeRecorded(
        address indexed account,
        address indexed sourceModule,
        address indexed token,
        uint256 normalizedDelta,
        uint256 newTotalVolume,
        uint256 activeTierIndex
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedOwner(msg.sender);
        _;
    }

    constructor() {
        owner = msg.sender;

        // Tier 0: Standard Bot ($0+) -> 0.08% swap / 0.05% vault & liquidity
        _tiers.push(
            FeeTier({
                minVolume: 0,
                swapFeeBps: 8,
                vaultFeeBps: 5,
                liquidityFeeBps: 5
            })
        );

        // Tier 1: Pro Bot ($50,000+) -> 0.05% swap / 0.03% vault & liquidity
        _tiers.push(
            FeeTier({
                minVolume: 50_000 * 1e6,
                swapFeeBps: 5,
                vaultFeeBps: 3,
                liquidityFeeBps: 3
            })
        );

        // Tier 2: Whale / Institutional Bot ($500,000+) -> 0.02% swap / 0.01% vault & liquidity
        _tiers.push(
            FeeTier({
                minVolume: 500_000 * 1e6,
                swapFeeBps: 2,
                vaultFeeBps: 1,
                liquidityFeeBps: 1
            })
        );
    }

    // -------------------------------------------------------------------------
    // Admin Configuration (Owner Only)
    // -------------------------------------------------------------------------

    function setAuthorizedRecorder(address recorder, bool authorized) external onlyOwner {
        require(recorder != address(0), "FeeTier: zero recorder");
        authorizedRecorders[recorder] = authorized;
        emit RecorderAuthorized(recorder, authorized);
    }

    function setTiers(FeeTier[] calldata newTiers) external onlyOwner {
        if (newTiers.length == 0 || newTiers.length > 10) revert InvalidTierConfig();
        if (newTiers[0].minVolume != 0) revert InvalidTierConfig();

        delete _tiers;
        uint256 prevMin = 0;

        for (uint256 i = 0; i < newTiers.length; ++i) {
            FeeTier calldata t = newTiers[i];
            if (i > 0 && t.minVolume <= prevMin) revert InvalidTierConfig();
            if (t.swapFeeBps > MAX_FEE_BPS) revert FeeTooHigh(t.swapFeeBps, MAX_FEE_BPS);
            if (t.vaultFeeBps > MAX_FEE_BPS) revert FeeTooHigh(t.vaultFeeBps, MAX_FEE_BPS);
            if (t.liquidityFeeBps > MAX_FEE_BPS) revert FeeTooHigh(t.liquidityFeeBps, MAX_FEE_BPS);

            _tiers.push(t);
            prevMin = t.minVolume;
        }

        emit TiersUpdated(newTiers.length);
    }

    /// @notice Grants a partner or market-maker bot a custom VIP discount override (down to 0 bps).
    function setCustomOverride(
        address account,
        bool enabled,
        uint16 swapFeeBps,
        uint16 vaultFeeBps,
        uint16 liquidityFeeBps
    ) external onlyOwner {
        require(account != address(0), "FeeTier: zero account");
        if (swapFeeBps > MAX_FEE_BPS) revert FeeTooHigh(swapFeeBps, MAX_FEE_BPS);
        if (vaultFeeBps > MAX_FEE_BPS) revert FeeTooHigh(vaultFeeBps, MAX_FEE_BPS);
        if (liquidityFeeBps > MAX_FEE_BPS) revert FeeTooHigh(liquidityFeeBps, MAX_FEE_BPS);

        customOverrides[account] = CustomFeeOverride({
            enabled: enabled,
            swapFeeBps: swapFeeBps,
            vaultFeeBps: vaultFeeBps,
            liquidityFeeBps: liquidityFeeBps
        });

        emit CustomOverrideUpdated(account, enabled, swapFeeBps, vaultFeeBps, liquidityFeeBps);
    }

    // -------------------------------------------------------------------------
    // Volume Recording & Fee Resolution
    // -------------------------------------------------------------------------

    function recordVolume(address account, address token, uint256 amount) external override {
        if (!authorizedRecorders[msg.sender] && msg.sender != owner) {
            revert UnauthorizedRecorder(msg.sender);
        }
        if (amount == 0) return;

        uint256 normalized = _normalizeTo6Decimals(token, amount);
        uint256 updated = accountVolume[account] + normalized;
        accountVolume[account] = updated;

        (uint256 tierIdx, ) = getAccountTier(account);
        emit VolumeRecorded(account, msg.sender, token, normalized, updated, tierIdx);
    }

    function getEffectiveFeeBps(address account, uint8 actionType) external view override returns (uint16) {
        CustomFeeOverride storage ov = customOverrides[account];
        if (ov.enabled) {
            return _pickActionFee(actionType, ov.swapFeeBps, ov.vaultFeeBps, ov.liquidityFeeBps);
        }

        (, FeeTier memory tier) = getAccountTier(account);
        return _pickActionFee(actionType, tier.swapFeeBps, tier.vaultFeeBps, tier.liquidityFeeBps);
    }

    function getAccountTier(address account) public view returns (uint256 tierIndex, FeeTier memory tier) {
        uint256 vol = accountVolume[account];
        uint256 len = _tiers.length;
        tierIndex = 0;
        for (uint256 i = len; i > 0; --i) {
            if (vol >= _tiers[i - 1].minVolume) {
                tierIndex = i - 1;
                break;
            }
        }
        tier = _tiers[tierIndex];
    }

    function getTiers() external view returns (FeeTier[] memory) {
        return _tiers;
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _pickActionFee(
        uint8 actionType,
        uint16 swapBps,
        uint16 vaultBps,
        uint16 liquidityBps
    ) private pure returns (uint16) {
        if (actionType == ACTION_SWAP) return swapBps;
        if (actionType == ACTION_VAULT) return vaultBps;
        if (actionType == ACTION_LIQUIDITY) return liquidityBps;
        revert InvalidActionType(actionType);
    }

    function _normalizeTo6Decimals(address token, uint256 amount) private view returns (uint256) {
        if (token == address(0)) {
            return amount / 1e12; // 18 -> 6 decimals
        }
        (bool ok, bytes memory ret) = token.staticcall(abi.encodeWithSelector(IERC20.decimals.selector));
        uint8 dec = (ok && ret.length >= 32) ? abi.decode(ret, (uint8)) : 6;
        if (dec == 6) return amount;
        if (dec > 6) {
            return amount / (10 ** (dec - 6));
        }
        return amount * (10 ** (6 - dec));
    }
}
