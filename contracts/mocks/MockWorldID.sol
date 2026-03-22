// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../interfaces/IWorldID.sol";

/// @title MockWorldID
/// @notice Mock implementation of the World ID Router for testing.
/// @dev Mimics the exact verifyProof signature. By default, proofs pass.
///      Use setShouldRevert(true) to simulate ZK proof rejection.
contract MockWorldID is IWorldID {
    /// @notice When true, verifyProof will revert (simulating invalid proof).
    bool public shouldRevert;

    /// @notice Custom error for mock rejection.
    error MockProofRejected();

    /// @notice Toggles whether verifyProof should revert.
    /// @param _shouldRevert True to reject all proofs, false to accept.
    function setShouldRevert(bool _shouldRevert) external {
        shouldRevert = _shouldRevert;
    }

    /// @notice Mock implementation of verifyProof.
    /// @dev Reverts if shouldRevert is true, otherwise does nothing (proof passes).
    function verifyProof(
        uint256, // root
        uint256, // groupId
        uint256, // signalHash
        uint256, // nullifierHash
        uint256, // externalNullifierHash
        uint256[8] calldata // proof
    ) external view override {
        if (shouldRevert) {
            revert MockProofRejected();
        }
        // Proof passes — no-op
    }
}
