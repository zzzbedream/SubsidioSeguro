// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IWorldID
/// @notice Interface for the World ID Router contract (Legacy v3.0).
/// @dev See https://docs.world.org/world-id/reference/contracts
interface IWorldID {
    /// @notice Verifies a World ID zero-knowledge proof.
    /// @dev Reverts if the proof is invalid. Does NOT revert on success.
    /// @param root The root of the Merkle tree (provided by the World ID SDK).
    /// @param groupId Must be 1 for Orb-verified users.
    /// @param signalHash The keccak256 hash of the signal, reduced to a field element.
    /// @param nullifierHash Anonymous user identifier for this action.
    /// @param externalNullifierHash Identifies the app + action combination.
    /// @param proof The ZK proof as 8 uint256 values.
    function verifyProof(
        uint256 root,
        uint256 groupId,
        uint256 signalHash,
        uint256 nullifierHash,
        uint256 externalNullifierHash,
        uint256[8] calldata proof
    ) external view;
}
