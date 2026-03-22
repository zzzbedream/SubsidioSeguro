// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "./interfaces/IWorldID.sol";
import "./helpers/ByteHasher.sol";

/// @title NullifierRegistry
/// @author SubsidioSeguro
/// @notice Registers ZK-verified nullifiers for government subsidy fraud prevention.
/// @dev Verifies World ID proofs on-chain, stores nullifiers with TTL auto-expiry,
///      and supports a Relayer pattern so citizens never pay gas.
///
///      Architecture:
///      - signal = idTramiteHash (anchors proof to specific trámite, prevents replay)
///      - TTL auto-expiry satisfies SERNAC data retention requirements
///      - RELAYER_ROLE pays gas on behalf of citizens (Account Abstraction pattern)
///      - On-chain ZK verification via IWorldID.verifyProof (not "trust me bro")
contract NullifierRegistry is AccessControl, Pausable {
    using ByteHasher for bytes;

    // =========================================================================
    //                               ROLES
    // =========================================================================

    /// @notice Role for contract administration (revoke, TTL, config).
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    /// @notice Role for emergency pause/unpause.
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    /// @notice Role for gas-sponsoring backend relayer.
    bytes32 public constant RELAYER_ROLE = keccak256("RELAYER_ROLE");

    // =========================================================================
    //                               STATE
    // =========================================================================

    /// @notice World ID Router contract for on-chain ZK proof verification.
    IWorldID public immutable worldIdRouter;

    /// @notice Group ID for Orb-verified users (always 1).
    uint256 public constant GROUP_ID = 1;

    /// @notice Default time-to-live in seconds for nullifier registrations.
    uint256 public defaultTTLSeconds;

    /// @notice When true, only addresses with RELAYER_ROLE can call registerAndVerify.
    bool public relayerRestricted;

    /// @notice Composite key => expiration timestamp. 0 means not registered.
    mapping(bytes32 => uint256) private _nullifierExpirations;

    // =========================================================================
    //                               EVENTS
    // =========================================================================

    /// @notice Emitted when a nullifier is successfully registered after ZK verification.
    /// @param compositeKey The keccak256(nullifierHash, signal) composite key.
    /// @param nullifierHash The World ID nullifier hash.
    /// @param signal The idTramiteHash used as ZK signal.
    /// @param expiresAt The timestamp when this registration expires.
    /// @param registrant The address that submitted the transaction (relayer).
    event NullifierRegistered(
        bytes32 indexed compositeKey,
        uint256 indexed nullifierHash,
        bytes32 indexed signal,
        uint256 expiresAt,
        address registrant
    );

    /// @notice Emitted when an admin revokes a nullifier registration.
    /// @param compositeKey The composite key that was revoked.
    event NullifierRevoked(bytes32 indexed compositeKey);

    /// @notice Emitted when the default TTL is updated.
    /// @param newTTLSeconds The new TTL in seconds.
    event DefaultTTLUpdated(uint256 newTTLSeconds);

    /// @notice Emitted when the relayer restriction is toggled.
    /// @param restricted Whether relayer restriction is now enabled.
    event RelayerRestrictionUpdated(bool restricted);

    // =========================================================================
    //                               ERRORS
    // =========================================================================

    /// @notice Thrown when attempting to register a nullifier that is still active.
    error NullifierAlreadyActive(bytes32 compositeKey, uint256 expiresAt);

    /// @notice Thrown when a non-relayer tries to call when relayer restriction is on.
    error OnlyRelayerAllowed();

    /// @notice Thrown when a TTL of zero days is provided and no default is set.
    error InvalidTTL();

    /// @notice Thrown when trying to revoke a nullifier that is not active.
    error NullifierNotActive(bytes32 compositeKey);

    // =========================================================================
    //                             CONSTRUCTOR
    // =========================================================================

    /// @notice Deploys the NullifierRegistry.
    /// @param _worldIdRouter Address of the World ID Router contract.
    /// @param _defaultTTLDays Default TTL in days for nullifier registrations.
    /// @param _relayerRestricted Whether to restrict registration to RELAYER_ROLE.
    constructor(
        IWorldID _worldIdRouter,
        uint256 _defaultTTLDays,
        bool _relayerRestricted
    ) {
        worldIdRouter = _worldIdRouter;
        defaultTTLSeconds = _defaultTTLDays * 1 days;
        relayerRestricted = _relayerRestricted;

        // Deployer gets all roles initially (transfer to multisig in production)
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
        _grantRole(PAUSER_ROLE, msg.sender);
        _grantRole(RELAYER_ROLE, msg.sender);
    }

    // =========================================================================
    //                          CORE FUNCTIONS
    // =========================================================================

    /// @notice Registers a nullifier after on-chain ZK proof verification.
    /// @dev The signal (idTramiteHash) is embedded in the ZK proof, preventing replay.
    ///      The Relayer pays gas but cannot forge identity — verifyProof would revert.
    /// @param signal The idTramiteHash, used as the ZK signal (bytes32, pre-hashed off-chain).
    /// @param root The Merkle root from the World ID SDK.
    /// @param nullifierHash The anonymous user identifier from the ZK proof.
    /// @param externalNullifierHash The app+action identifier hash.
    /// @param proof The ZK proof as 8 uint256 values.
    /// @param ttlDays TTL override in days. Pass 0 to use the contract default.
    function registerAndVerify(
        bytes32 signal,
        uint256 root,
        uint256 nullifierHash,
        uint256 externalNullifierHash,
        uint256[8] calldata proof,
        uint256 ttlDays
    ) external whenNotPaused {
        // 1. Relayer restriction check (anti-griefing)
        if (relayerRestricted && !hasRole(RELAYER_ROLE, msg.sender)) {
            revert OnlyRelayerAllowed();
        }

        // 2. Compute signal hash for ZK verification
        uint256 signalHash = abi.encodePacked(signal).hashToField();

        // 3. On-chain ZK verification — reverts if proof is invalid
        worldIdRouter.verifyProof(
            root,
            GROUP_ID,
            signalHash,
            nullifierHash,
            externalNullifierHash,
            proof
        );

        // 4. Compute composite key
        bytes32 compositeKey = keccak256(
            abi.encodePacked(nullifierHash, signal)
        );

        // 5. Check if nullifier is still active (not expired)
        uint256 existingExpiry = _nullifierExpirations[compositeKey];
        if (existingExpiry != 0 && block.timestamp < existingExpiry) {
            revert NullifierAlreadyActive(compositeKey, existingExpiry);
        }

        // 6. Calculate effective TTL
        uint256 effectiveTTLSeconds = ttlDays > 0
            ? ttlDays * 1 days
            : defaultTTLSeconds;
        if (effectiveTTLSeconds == 0) {
            revert InvalidTTL();
        }

        // 7. Store expiration
        uint256 expiresAt = block.timestamp + effectiveTTLSeconds;
        _nullifierExpirations[compositeKey] = expiresAt;

        // 8. Emit event for auditing
        emit NullifierRegistered(
            compositeKey,
            nullifierHash,
            signal,
            expiresAt,
            msg.sender
        );
    }

    // =========================================================================
    //                          VIEW FUNCTIONS
    // =========================================================================

    /// @notice Checks if a nullifier is currently valid (registered and not expired).
    /// @param compositeKey The keccak256(nullifierHash, signal) to check.
    /// @return valid True if the nullifier is active and has not expired.
    function isNullifierValid(
        bytes32 compositeKey
    ) external view returns (bool valid) {
        uint256 expiry = _nullifierExpirations[compositeKey];
        return expiry != 0 && block.timestamp < expiry;
    }

    /// @notice Returns the expiration timestamp for a composite key.
    /// @param compositeKey The composite key to query.
    /// @return expiresAt The expiration timestamp (0 if never registered or revoked).
    function getExpiration(
        bytes32 compositeKey
    ) external view returns (uint256 expiresAt) {
        return _nullifierExpirations[compositeKey];
    }

    /// @notice Helper to compute the composite key off-chain or in tests.
    /// @param nullifierHash The World ID nullifier hash.
    /// @param signal The idTramiteHash (bytes32).
    /// @return compositeKey The resulting keccak256 composite key.
    function computeCompositeKey(
        uint256 nullifierHash,
        bytes32 signal
    ) external pure returns (bytes32 compositeKey) {
        return keccak256(abi.encodePacked(nullifierHash, signal));
    }

    // =========================================================================
    //                         ADMIN FUNCTIONS
    // =========================================================================

    /// @notice Revokes an active nullifier registration (admin only).
    /// @dev Sets expiration to 0, making isNullifierValid return false.
    ///      The NullifierRevoked event provides an audit trail.
    /// @param nullifierHash The nullifier hash of the registration.
    /// @param signal The signal (idTramiteHash) of the registration.
    function revokeNullifier(
        uint256 nullifierHash,
        bytes32 signal
    ) external onlyRole(ADMIN_ROLE) {
        bytes32 compositeKey = keccak256(
            abi.encodePacked(nullifierHash, signal)
        );

        uint256 expiry = _nullifierExpirations[compositeKey];
        if (expiry == 0 || block.timestamp >= expiry) {
            revert NullifierNotActive(compositeKey);
        }

        _nullifierExpirations[compositeKey] = 0;

        emit NullifierRevoked(compositeKey);
    }

    /// @notice Updates the default TTL for new registrations.
    /// @param _ttlDays New TTL in days.
    function setDefaultTTLDays(
        uint256 _ttlDays
    ) external onlyRole(ADMIN_ROLE) {
        if (_ttlDays == 0) {
            revert InvalidTTL();
        }
        defaultTTLSeconds = _ttlDays * 1 days;
        emit DefaultTTLUpdated(defaultTTLSeconds);
    }

    /// @notice Toggles the relayer restriction for registerAndVerify.
    /// @param _restricted True to require RELAYER_ROLE, false for open access.
    function setRelayerRestricted(
        bool _restricted
    ) external onlyRole(ADMIN_ROLE) {
        relayerRestricted = _restricted;
        emit RelayerRestrictionUpdated(_restricted);
    }

    // =========================================================================
    //                         PAUSER FUNCTIONS
    // =========================================================================

    /// @notice Pauses all registration operations (emergency).
    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    /// @notice Unpauses registration operations.
    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }
}
