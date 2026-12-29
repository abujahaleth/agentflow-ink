// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

type ModeCode is bytes32;
type CallType is bytes1;
type ExecType is bytes1;
type ModeSelector is bytes4;
type ModePayload is bytes22;

/// @notice ERC-7579 Execution Mode encoding & decoding library
library ModeLib {
    CallType internal constant CALLTYPE_SINGLE = CallType.wrap(0x00);
    CallType internal constant CALLTYPE_BATCH = CallType.wrap(0x01);
    CallType internal constant CALLTYPE_STATIC = CallType.wrap(0xFE);
    CallType internal constant CALLTYPE_DELEGATECALL = CallType.wrap(0xFF);

    ExecType internal constant EXECTYPE_DEFAULT = ExecType.wrap(0x00);
    ExecType internal constant EXECTYPE_TRY = ExecType.wrap(0x01);

    ModeSelector internal constant MODE_DEFAULT = ModeSelector.wrap(bytes4(0x00000000));

    function decode(
        ModeCode mode
    )
        internal
        pure
        returns (CallType callType, ExecType execType, ModeSelector modeSelector, ModePayload modePayload)
    {
        bytes32 raw = ModeCode.unwrap(mode);
        callType = CallType.wrap(bytes1(raw));
        execType = ExecType.wrap(bytes1(raw << 8));
        modeSelector = ModeSelector.wrap(bytes4(raw << 48));
        modePayload = ModePayload.wrap(bytes22(raw << 80));
    }

    function encode(
        CallType callType,
        ExecType execType,
        ModeSelector modeSelector,
        ModePayload modePayload
    ) internal pure returns (ModeCode) {
        return ModeCode.wrap(
            bytes32(
                abi.encodePacked(
                    CallType.unwrap(callType),
                    ExecType.unwrap(execType),
                    bytes4(0),
                    ModeSelector.unwrap(modeSelector),
                    ModePayload.unwrap(modePayload)
                )
            )
        );
    }

    function encodeSimpleSingle() internal pure returns (ModeCode) {
        return encode(CALLTYPE_SINGLE, EXECTYPE_DEFAULT, MODE_DEFAULT, ModePayload.wrap(bytes22(0)));
    }

    function encodeSimpleBatch() internal pure returns (ModeCode) {
        return encode(CALLTYPE_BATCH, EXECTYPE_DEFAULT, MODE_DEFAULT, ModePayload.wrap(bytes22(0)));
    }

    function encodeTrySingle() internal pure returns (ModeCode) {
        return encode(CALLTYPE_SINGLE, EXECTYPE_TRY, MODE_DEFAULT, ModePayload.wrap(bytes22(0)));
    }

    function encodeTryBatch() internal pure returns (ModeCode) {
        return encode(CALLTYPE_BATCH, EXECTYPE_TRY, MODE_DEFAULT, ModePayload.wrap(bytes22(0)));
    }

    function encodeDelegateCall() internal pure returns (ModeCode) {
        return encode(CALLTYPE_DELEGATECALL, EXECTYPE_DEFAULT, MODE_DEFAULT, ModePayload.wrap(bytes22(0)));
    }

    function eqCallType(CallType a, CallType b) internal pure returns (bool) {
        return CallType.unwrap(a) == CallType.unwrap(b);
    }

    function eqExecType(ExecType a, ExecType b) internal pure returns (bool) {
        return ExecType.unwrap(a) == ExecType.unwrap(b);
    }
}
