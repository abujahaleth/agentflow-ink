// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice Secp256k1 ECDSA verification with EIP-2 low-S malleability protection
library ECDSALib {
    uint256 internal constant SECP256K1N_HALF =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    function toEthSignedMessageHash(bytes32 hash) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", hash));
    }

    function tryRecover(bytes32 hash, bytes memory signature) internal pure returns (address signer, bool valid) {
        if (signature.length != 65) {
            return (address(0), false);
        }

        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := mload(add(signature, 0x20))
            s := mload(add(signature, 0x40))
            v := byte(0, mload(add(signature, 0x60)))
        }

        if (v < 27) {
            v += 27;
        }
        if (v != 27 && v != 28) {
            return (address(0), false);
        }
        if (uint256(s) > SECP256K1N_HALF) {
            return (address(0), false);
        }

        signer = ecrecover(hash, v, r, s);
        if (signer == address(0)) {
            return (address(0), false);
        }
        return (signer, true);
    }

    function tryRecoverCalldata(
        bytes32 hash,
        bytes calldata signature
    ) internal pure returns (address signer, bool valid) {
        if (signature.length != 65) {
            return (address(0), false);
        }
        bytes32 r = bytes32(signature[0:32]);
        bytes32 s = bytes32(signature[32:64]);
        uint8 v = uint8(signature[64]);

        if (v < 27) {
            v += 27;
        }
        if (v != 27 && v != 28) {
            return (address(0), false);
        }
        if (uint256(s) > SECP256K1N_HALF) {
            return (address(0), false);
        }

        signer = ecrecover(hash, v, r, s);
        if (signer == address(0)) {
            return (address(0), false);
        }
        return (signer, true);
    }
}
