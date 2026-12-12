// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title RecordRegistry
 * @notice Minimal on-chain SHA-256 attestation registry for SealVault compliance records.
 * @dev Records are keyed by keccak256(abi.encodePacked(recordUid)).
 */
contract RecordRegistry {
    struct RecordAttestation {
        bytes32 contentHash;
        string recordUid;
        string revision;
        address attestor;
        uint64 timestamp;
        bool active;
    }

    mapping(bytes32 => RecordAttestation) private _records;
    mapping(bytes32 => RecordAttestation[]) private _revisions;

    event RecordAnchored(
        bytes32 indexed recordKey,
        string recordUid,
        string revision,
        bytes32 indexed contentHash,
        address indexed attestor,
        uint64 timestamp
    );

    event RecordSuperseded(
        bytes32 indexed recordKey,
        string recordUid,
        string previousRevision,
        string newRevision,
        bytes32 indexed previousHash,
        bytes32 indexed newHash,
        address attestor,
        uint64 timestamp
    );

    error EmptyField();
    error InvalidHash();
    error AlreadyAnchored(string recordUid);
    error RecordNotFound(string recordUid);
    error RecordInactive(string recordUid);
    error UnauthorizedAttestor(address caller, address attestor);

    function _keyFor(string calldata recordUid) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(recordUid));
    }

    /**
     * @notice Anchor an initial SHA-256 hash for a SealVault record UID.
     */
    function anchorRecord(
        string calldata recordUid,
        string calldata revision,
        bytes32 contentHash
    ) external {
        if (bytes(recordUid).length == 0 || bytes(revision).length == 0) {
            revert EmptyField();
        }
        if (contentHash == bytes32(0)) {
            revert InvalidHash();
        }

        bytes32 key = _keyFor(recordUid);
        if (_records[key].timestamp != 0) {
            revert AlreadyAnchored(recordUid);
        }

        uint64 ts = uint64(block.timestamp);
        RecordAttestation memory entry = RecordAttestation({
            contentHash: contentHash,
            recordUid: recordUid,
            revision: revision,
            attestor: msg.sender,
            timestamp: ts,
            active: true
        });

        _records[key] = entry;
        _revisions[key].push(entry);

        emit RecordAnchored(key, recordUid, revision, contentHash, msg.sender, ts);
    }

    /**
     * @notice Supersede an existing active record with a new revision and SHA-256 hash.
     * @dev Restricted to the original attestor of the record.
     */
    function supersedeRecord(
        string calldata recordUid,
        string calldata newRevision,
        bytes32 newContentHash
    ) external {
        if (bytes(recordUid).length == 0 || bytes(newRevision).length == 0) {
            revert EmptyField();
        }
        if (newContentHash == bytes32(0)) {
            revert InvalidHash();
        }

        bytes32 key = _keyFor(recordUid);
        RecordAttestation storage current = _records[key];
        if (current.timestamp == 0) {
            revert RecordNotFound(recordUid);
        }
        if (!current.active) {
            revert RecordInactive(recordUid);
        }
        if (current.attestor != msg.sender) {
            revert UnauthorizedAttestor(msg.sender, current.attestor);
        }

        string memory prevRevision = current.revision;
        bytes32 prevHash = current.contentHash;
        uint64 ts = uint64(block.timestamp);

        current.contentHash = newContentHash;
        current.revision = newRevision;
        current.timestamp = ts;

        _revisions[key].push(current);

        emit RecordSuperseded(
            key,
            recordUid,
            prevRevision,
            newRevision,
            prevHash,
            newContentHash,
            msg.sender,
            ts
        );
    }

    /**
     * @notice Read the latest attestation for a record UID (zeroed if unanchored).
     */
    function getRecord(
        string calldata recordUid
    )
        external
        view
        returns (
            bytes32 contentHash,
            string memory revision,
            address attestor,
            uint64 timestamp,
            bool active
        )
    {
        RecordAttestation storage rec = _records[_keyFor(recordUid)];
        return (rec.contentHash, rec.revision, rec.attestor, rec.timestamp, rec.active);
    }

    /**
     * @notice Verify whether a candidate SHA-256 digest matches the latest anchored hash.
     */
    function verifyHash(
        string calldata recordUid,
        bytes32 candidateHash
    )
        external
        view
        returns (
            bool matches,
            bool anchored,
            bytes32 anchoredHash,
            string memory revision,
            address attestor,
            uint64 timestamp
        )
    {
        RecordAttestation storage rec = _records[_keyFor(recordUid)];
        if (rec.timestamp == 0 || !rec.active) {
            return (false, false, bytes32(0), "", address(0), 0);
        }
        return (
            rec.contentHash == candidateHash,
            true,
            rec.contentHash,
            rec.revision,
            rec.attestor,
            rec.timestamp
        );
    }

    function getRevisionCount(string calldata recordUid) external view returns (uint256) {
        return _revisions[_keyFor(recordUid)].length;
    }

    function getRevisionAt(
        string calldata recordUid,
        uint256 index
    )
        external
        view
        returns (
            bytes32 contentHash,
            string memory revision,
            address attestor,
            uint64 timestamp,
            bool active
        )
    {
        RecordAttestation storage rec = _revisions[_keyFor(recordUid)][index];
        return (rec.contentHash, rec.revision, rec.attestor, rec.timestamp, rec.active);
    }
}
