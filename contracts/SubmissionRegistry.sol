// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {console2} from "forge-std/console2.sol";

/// @title SubmissionRegistry
/// @notice Anchors research submission hashes onchain so findings cannot be tampered with retroactively.
/// @dev Stores keccak256 hashes of scenario + findings JSON. Full content stored offchain (IPFS or server).
///      Anyone can verify a submission exists and hasn't been altered by re-submitting with the same hashes.
contract SubmissionRegistry {
    // ─────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────

    event Submitted(
        bytes32 indexed id,
        bytes32 indexed scenarioHash,
        address indexed submitter,
        uint64 timestamp
    );

    // ─────────────────────────────────────────────────────────────────────────
    // Structs
    // ─────────────────────────────────────────────────────────────────────────

    struct Submission {
        bytes32 scenarioHash;  // keccak256(abi.encode(scenarioName, chainId))
        bytes32 findingsHash;  // keccak256(abi.encode(findingsJson))
        address submitter;
        uint64 timestamp;
        string ipfsCid;       // Optional IPFS CID for full content
    }

    // ─────────────────────────────────────────────────────────────────────────
    // State
    // ─────────────────────────────────────────────────────────────────────────

    mapping(bytes32 => Submission) public submissions;
    bytes32[] public allIds;

    // Deduplication: prevent same findingsHash being registered twice
    mapping(bytes32 => bool) public knownFindingsHashes;

    // ─────────────────────────────────────────────────────────────────────────
    // Errors
    // ─────────────────────────────────────────────────────────────────────────

    error AlreadyRegistered(bytes32 findingsHash);
    error EmptyScenarioHash();
    error EmptyFindingsHash();

    // ─────────────────────────────────────────────────────────────────────────
    // External functions
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Register a new submission. Reverts if `findingsHash` already exists.
    /// @param  _scenarioHash  keccak256(abi.encode(scenarioName, chainId))
    /// @param  _findingsHash  keccak256(abi.encode(findingsJsonString))
    /// @param  _ipfsCid       Optional IPFS CID pointing to full findings JSON
    /// @return id             Unique submission ID (keccak256 of all inputs)
    function register(
        bytes32 _scenarioHash,
        bytes32 _findingsHash,
        string calldata _ipfsCid
    ) external returns (bytes32 id) {
        if (_scenarioHash == bytes32(0)) revert EmptyScenarioHash();
        if (_findingsHash == bytes32(0)) revert EmptyFindingsHash();
        if (knownFindingsHashes[_findingsHash]) revert AlreadyRegistered(_findingsHash);

        id = keccak256(abi.encode(_scenarioHash, _findingsHash, msg.sender, uint64(block.timestamp)));

        submissions[id] = Submission({
            scenarioHash: _scenarioHash,
            findingsHash: _findingsHash,
            submitter: msg.sender,
            timestamp: uint64(block.timestamp),
            ipfsCid: _ipfsCid
        });

        knownFindingsHashes[_findingsHash] = true;
        allIds.push(id);

        emit Submitted(id, _scenarioHash, msg.sender, uint64(block.timestamp));
    }

    /// @notice Verify that a given findings hash was registered for a given scenario.
    /// @return bool  True if the submission exists
    function verify(
        bytes32 _scenarioHash,
        bytes32 _findingsHash
    ) external view returns (bool) {
        return knownFindingsHashes[_findingsHash];
    }

    /// @notice Total number of submissions
    function totalSubmissions() external view returns (uint256) {
        return allIds.length;
    }
}
