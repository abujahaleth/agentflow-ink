// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import { IERC20 } from "../interfaces/IERC20.sol";
import {
    IEntryPoint,
    IPaymaster,
    PackedUserOperation,
    ValidationDataLib
} from "../interfaces/IERC4337.sol";
import { ECDSALib } from "../libraries/ECDSALib.sol";
import { InkConstants } from "../libraries/InkConstants.sol";

/// @title InkPaymasterAdapter
/// @notice ERC-4337 v0.7/v0.8 Paymaster for Ink L2 Mainnet (57073) & Ink Sepolia (763373)
///         with built-in protocol fee collection and treasury withdrawal.
/// @dev Supports two autonomous agent gas-management modes via `paymasterAndData[52:]`:
///      - MODE_SPONSORED (0x00): Verifying off-chain sponsor signature with (validUntil, validAfter)
///        for gasless agent execution; accrues `feeBps` protocol fee in native ETH withdrawable to `treasury`.
///      - MODE_ERC20_GAS (0x01): Stablecoin gas payment (USDC / USD₮0 / USDG on Ink L2) using
///        configured token-per-ETH exchange rate; reimburses gas cost and collects `feeBps` protocol fee
///        withdrawable to `treasury`.
contract InkPaymasterAdapter is IPaymaster {
    uint8 public constant MODE_SPONSORED = 0;
    uint8 public constant MODE_ERC20_GAS = 1;

    uint16 public constant MAX_FEE_BPS = 500; // Maximum 5.00% protocol fee cap
    uint256 public constant BPS_DENOMINATOR = 10_000;

    /// @dev Standard ERC-4337 v0.7/v0.8 paymasterData offset:
    ///      [0..19]: paymaster address (20B)
    ///      [20..35]: paymasterVerificationGasLimit (16B)
    ///      [36..51]: paymasterPostOpGasLimit (16B)
    ///      [52..]: custom paymaster data
    uint256 public constant PAYMASTER_DATA_OFFSET = 52;

    struct GasTokenConfig {
        bool supported;
        uint256 tokensPerEth; // Number of smallest token units per 1e18 wei ETH
        uint16 markupBps;     // Gas oracle markup in basis points (e.g., 500 = 5%)
    }

    address public immutable ENTRY_POINT;
    address public owner;
    address public sponsorSigner;
    address public treasury;
    uint16 public feeBps;
    /// @notice Optional max wei gas cap per single sponsored op (0 = uncapped) to prevent spam drain
    uint256 public maxSponsoredGasWei;

    /// @notice Accrued protocol fees per ERC-20 gas token (and address(0) for sponsored ETH fees)
    mapping(address token => uint256) public accumulatedFees;
    mapping(address token => GasTokenConfig) public gasTokens;

    error Unauthorized(address caller);
    error InvalidTreasury();
    error FeeTooHigh(uint16 attemptedBps, uint16 maxBps);
    error NoFeesToWithdraw(address token);
    error InvalidPaymasterData();
    error UnsupportedGasToken(address token);
    error SponsoredGasCapExceeded(uint256 maxCost, uint256 maxAllowed);
    error InsufficientGasTokenAllowance(address account, address token, uint256 required);
    error TokenTransferFailed();
    error EthTransferFailed();

    event SponsorSignerUpdated(address indexed previousSigner, address indexed newSigner);
    event TreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);
    event FeeBpsUpdated(uint16 previousFeeBps, uint16 newFeeBps);
    event MaxSponsoredGasWeiUpdated(uint256 previousMaxWei, uint256 newMaxWei);
    event ProtocolFeeCollected(
        address indexed sender,
        address indexed token,
        uint256 feeAmount,
        address indexed treasury
    );
    event FeesWithdrawn(address indexed treasury, address indexed token, uint256 amount);
    event GasTokenConfigured(address indexed token, bool supported, uint256 tokensPerEth, uint16 markupBps);
    event GasSponsored(
        address indexed sender,
        bytes32 indexed userOpHash,
        uint256 actualGasCost,
        uint256 protocolFeeWei
    );
    event GasPaidInERC20(
        address indexed sender,
        address indexed token,
        uint256 actualGasCostWei,
        uint256 gasTokenAmount,
        uint256 protocolFeeAmount
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized(msg.sender);
        _;
    }

    modifier onlyEntryPoint() {
        if (msg.sender != ENTRY_POINT) revert Unauthorized(msg.sender);
        _;
    }

    constructor(address entryPoint_, address sponsorSigner_, address treasury_, uint16 feeBps_) {
        require(entryPoint_ != address(0), "Paymaster: zero EntryPoint");
        require(sponsorSigner_ != address(0), "Paymaster: zero signer");
        if (treasury_ == address(0)) revert InvalidTreasury();
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_, MAX_FEE_BPS);

        ENTRY_POINT = entryPoint_;
        owner = msg.sender;
        sponsorSigner = sponsorSigner_;
        treasury = treasury_;
        feeBps = feeBps_;
    }

    // -------------------------------------------------------------------------
    // Admin, Protocol Fee & EntryPoint Deposit Management (Owner Only)
    // -------------------------------------------------------------------------

    function setSponsorSigner(address newSigner) external onlyOwner {
        require(newSigner != address(0), "Paymaster: zero signer");
        emit SponsorSignerUpdated(sponsorSigner, newSigner);
        sponsorSigner = newSigner;
    }

    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert InvalidTreasury();
        emit TreasuryUpdated(treasury, newTreasury);
        treasury = newTreasury;
    }

    function setFeeBps(uint16 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh(newFeeBps, MAX_FEE_BPS);
        uint16 prev = feeBps;
        feeBps = newFeeBps;
        emit FeeBpsUpdated(prev, newFeeBps);
    }

    function setMaxSponsoredGasWei(uint256 newMaxWei) external onlyOwner {
        uint256 prev = maxSponsoredGasWei;
        maxSponsoredGasWei = newMaxWei;
        emit MaxSponsoredGasWeiUpdated(prev, newMaxWei);
    }

    /// @notice Withdraws accumulated protocol fees to `treasury`.
    /// @param token Pass ERC-20 address for stablecoin fees, or `address(0)` for sponsored ETH fees.
    function withdrawFees(address token) external onlyOwner {
        uint256 amount = accumulatedFees[token];
        if (amount == 0) revert NoFeesToWithdraw(token);

        accumulatedFees[token] = 0;

        if (token == address(0)) {
            if (address(this).balance >= amount) {
                (bool ok, ) = payable(treasury).call{ value: amount }("");
                if (!ok) revert EthTransferFailed();
            } else {
                IEntryPoint(ENTRY_POINT).withdrawTo(payable(treasury), amount);
            }
        } else {
            bool ok = IERC20(token).transfer(treasury, amount);
            if (!ok) revert TokenTransferFailed();
        }

        emit FeesWithdrawn(treasury, token, amount);
    }

    function configureGasToken(
        address token,
        bool supported,
        uint256 tokensPerEth,
        uint16 markupBps
    ) external onlyOwner {
        require(token != address(0), "Paymaster: zero token");
        require(markupBps <= 2000, "Paymaster: markup too high");
        gasTokens[token] = GasTokenConfig({
            supported: supported,
            tokensPerEth: tokensPerEth,
            markupBps: markupBps
        });
        emit GasTokenConfigured(token, supported, tokensPerEth, markupBps);
    }

    function deposit() external payable {
        IEntryPoint(ENTRY_POINT).depositTo{ value: msg.value }(address(this));
    }

    function withdrawTo(address payable to, uint256 amount) external onlyOwner {
        IEntryPoint(ENTRY_POINT).withdrawTo(to, amount);
    }

    function getDeposit() external view returns (uint256) {
        return IEntryPoint(ENTRY_POINT).balanceOf(address(this));
    }

    function inkCanonicalPaymaster() external pure returns (address) {
        return InkConstants.INK_PUBLIC_PAYMASTER;
    }

    // -------------------------------------------------------------------------
    // Sponsorship Digest & Fee Quoting Helpers
    // -------------------------------------------------------------------------

    /// @notice Computes the domain-separated sponsorship hash signed by `sponsorSigner`.
    function getSponsorHash(
        PackedUserOperation calldata userOp,
        uint48 validUntil,
        uint48 validAfter
    ) public view returns (bytes32) {
        return
            keccak256(
                abi.encode(
                    block.chainid,
                    address(this),
                    ENTRY_POINT,
                    userOp.sender,
                    userOp.nonce,
                    keccak256(userOp.initCode),
                    keccak256(userOp.callData),
                    userOp.accountGasLimits,
                    userOp.preVerificationGas,
                    userOp.gasFees,
                    validUntil,
                    validAfter
                )
            );
    }

    /// @notice Quotes base gas reimbursement cost in `token` (excluding protocol fee).
    function quoteTokenCost(address token, uint256 weiCost) public view returns (uint256) {
        GasTokenConfig storage cfg = gasTokens[token];
        if (!cfg.supported) revert UnsupportedGasToken(token);
        uint256 baseTokens = (weiCost * cfg.tokensPerEth) / 1e18;
        if (baseTokens == 0 && weiCost > 0) {
            baseTokens = 1;
        }
        return (baseTokens * (BPS_DENOMINATOR + cfg.markupBps)) / BPS_DENOMINATOR;
    }

    /// @notice Quotes full ERC-20 gas payment split into base reimbursement and protocol fee.
    function quoteTotalTokenCost(
        address token,
        uint256 weiCost
    ) public view returns (uint256 gasCost, uint256 protocolFee, uint256 totalCost) {
        gasCost = quoteTokenCost(token, weiCost);
        protocolFee = (gasCost * feeBps) / BPS_DENOMINATOR;
        if (protocolFee == 0 && feeBps > 0 && gasCost > 0) {
            protocolFee = 1;
        }
        totalCost = gasCost + protocolFee;
    }

    // -------------------------------------------------------------------------
    // ERC-4337 IPaymaster
    // -------------------------------------------------------------------------

    function validatePaymasterUserOp(
        PackedUserOperation calldata userOp,
        bytes32 userOpHash,
        uint256 maxCost
    ) external view override onlyEntryPoint returns (bytes memory context, uint256 validationData) {
        if (userOp.paymasterAndData.length <= PAYMASTER_DATA_OFFSET) {
            revert InvalidPaymasterData();
        }

        uint8 mode = uint8(userOp.paymasterAndData[PAYMASTER_DATA_OFFSET]);
        bytes calldata customData = userOp.paymasterAndData[PAYMASTER_DATA_OFFSET + 1:];

        if (mode == MODE_SPONSORED) {
            if (maxSponsoredGasWei > 0 && maxCost > maxSponsoredGasWei) {
                revert SponsoredGasCapExceeded(maxCost, maxSponsoredGasWei);
            }
            // customData = abi.encode(uint48 validUntil, uint48 validAfter, bytes signature)
            (uint48 validUntil, uint48 validAfter, bytes memory sig) = abi.decode(
                customData,
                (uint48, uint48, bytes)
            );
            bytes32 hash = ECDSALib.toEthSignedMessageHash(getSponsorHash(userOp, validUntil, validAfter));
            (address recovered, bool valid) = ECDSALib.tryRecover(hash, sig);
            bool sigFailed = !(valid && recovered == sponsorSigner);
            context = abi.encode(MODE_SPONSORED, userOp.sender, userOpHash, address(0));
            validationData = ValidationDataLib.packValidationData(sigFailed, validUntil, validAfter);
        } else if (mode == MODE_ERC20_GAS) {
            // customData = abi.encode(address gasToken)
            address gasToken = abi.decode(customData, (address));
            (, , uint256 maxTotalTokenCost) = quoteTotalTokenCost(gasToken, maxCost);

            uint256 bal = IERC20(gasToken).balanceOf(userOp.sender);
            uint256 allow = IERC20(gasToken).allowance(userOp.sender, address(this));
            if (bal < maxTotalTokenCost || allow < maxTotalTokenCost) {
                revert InsufficientGasTokenAllowance(userOp.sender, gasToken, maxTotalTokenCost);
            }

            context = abi.encode(MODE_ERC20_GAS, userOp.sender, userOpHash, gasToken);
            validationData = ValidationDataLib.SIG_VALIDATION_SUCCESS;
        } else {
            revert InvalidPaymasterData();
        }
    }

    function postOp(
        PostOpMode,
        bytes calldata context,
        uint256 actualGasCost,
        uint256
    ) external override onlyEntryPoint {
        (uint8 mode, address sender, bytes32 userOpHash, address gasToken) = abi.decode(
            context,
            (uint8, address, bytes32, address)
        );

        if (mode == MODE_SPONSORED) {
            uint256 protocolFeeWei = (actualGasCost * feeBps) / BPS_DENOMINATOR;
            if (protocolFeeWei > 0) {
                accumulatedFees[address(0)] += protocolFeeWei;
                emit ProtocolFeeCollected(sender, address(0), protocolFeeWei, treasury);
            }
            emit GasSponsored(sender, userOpHash, actualGasCost, protocolFeeWei);
        } else if (mode == MODE_ERC20_GAS) {
            (uint256 gasTokenCost, uint256 protocolFee, ) = quoteTotalTokenCost(gasToken, actualGasCost);
            if (gasTokenCost > 0) {
                bool okGas = IERC20(gasToken).transferFrom(sender, treasury, gasTokenCost);
                if (!okGas) revert TokenTransferFailed();
            }
            if (protocolFee > 0) {
                bool okFee = IERC20(gasToken).transferFrom(sender, address(this), protocolFee);
                if (!okFee) revert TokenTransferFailed();
                accumulatedFees[gasToken] += protocolFee;
                emit ProtocolFeeCollected(sender, gasToken, protocolFee, treasury);
            }
            emit GasPaidInERC20(sender, gasToken, actualGasCost, gasTokenCost, protocolFee);
        }
    }

    receive() external payable {}
}
