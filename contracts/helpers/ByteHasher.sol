// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ByteHasher
/// @notice Library to hash bytes into a field element for ZK circuits.
/// @dev Adapted from worldcoin/world-id-contracts. Reduces a keccak256 digest
///      to a valid field element by shifting right by 8 bits.
library ByteHasher {
    /// @notice Hashes the input bytes to a field element.
    /// @param value The bytes value to hash.
    /// @return The hash reduced to a valid field element (uint256 >> 8).
    function hashToField(bytes memory value) internal pure returns (uint256) {
        return uint256(keccak256(abi.encodePacked(value))) >> 8;
    }
}
