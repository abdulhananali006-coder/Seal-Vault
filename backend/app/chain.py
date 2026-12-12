"""EVM chain client for the SealVault RecordRegistry smart contract.

Gracefully degrades when CHAIN_RPC_URL / CONTRACT_ADDRESS / SIGNER_PRIVATE_KEY
are not configured (unless CHAIN_REQUIRED=true), never fabricating fake
transaction hashes or block numbers.
"""

from __future__ import annotations

from app.config import (
    CHAIN_ID,
    CHAIN_REQUIRED,
    CHAIN_RPC_URL,
    CHAIN_TX_TIMEOUT_SECONDS,
    CONTRACT_ADDRESS,
    SIGNER_PRIVATE_KEY,
)

RECORD_REGISTRY_ABI = [
    {
        "inputs": [
            {"internalType": "string", "name": "recordUid", "type": "string"},
            {"internalType": "string", "name": "revision", "type": "string"},
            {"internalType": "bytes32", "name": "contentHash", "type": "bytes32"},
        ],
        "name": "anchorRecord",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function",
    },
    {
        "inputs": [
            {"internalType": "string", "name": "recordUid", "type": "string"},
            {"internalType": "string", "name": "newRevision", "type": "string"},
            {"internalType": "bytes32", "name": "newContentHash", "type": "bytes32"},
        ],
        "name": "supersedeRecord",
        "outputs": [],
        "stateMutability": "nonpayable",
        "type": "function",
    },
    {
        "inputs": [{"internalType": "string", "name": "recordUid", "type": "string"}],
        "name": "getRecord",
        "outputs": [
            {"internalType": "bytes32", "name": "contentHash", "type": "bytes32"},
            {"internalType": "string", "name": "revision", "type": "string"},
            {"internalType": "address", "name": "attestor", "type": "address"},
            {"internalType": "uint64", "name": "timestamp", "type": "uint64"},
            {"internalType": "bool", "name": "active", "type": "bool"},
        ],
        "stateMutability": "view",
        "type": "function",
    },
    {
        "inputs": [
            {"internalType": "string", "name": "recordUid", "type": "string"},
            {"internalType": "bytes32", "name": "candidateHash", "type": "bytes32"},
        ],
        "name": "verifyHash",
        "outputs": [
            {"internalType": "bool", "name": "matches", "type": "bool"},
            {"internalType": "bool", "name": "anchored", "type": "bool"},
            {"internalType": "bytes32", "name": "anchoredHash", "type": "bytes32"},
            {"internalType": "string", "name": "revision", "type": "string"},
            {"internalType": "address", "name": "attestor", "type": "address"},
            {"internalType": "uint64", "name": "timestamp", "type": "uint64"},
        ],
        "stateMutability": "view",
        "type": "function",
    },
]


class ChainError(Exception):
    """Raised when required blockchain anchoring or verification fails."""


def hex_digest_to_bytes32(sha256_hex: str) -> bytes:
    clean = sha256_hex.strip().lower().removeprefix("0x")
    if len(clean) != 64:
        raise ValueError(f"Expected 64-char SHA-256 hex string, got length {len(clean)}")
    return bytes.fromhex(clean)


def bytes32_to_hex_digest(raw: bytes) -> str:
    return bytes(raw).hex()


def _load_contract():
    from web3 import Web3

    w3 = Web3(Web3.HTTPProvider(CHAIN_RPC_URL))
    if not w3.is_connected():
        raise ChainError(f"Could not connect to chain RPC at {CHAIN_RPC_URL}")
    resolved_chain_id = CHAIN_ID or int(w3.eth.chain_id)
    checksum_addr = Web3.to_checksum_address(CONTRACT_ADDRESS)
    contract = w3.eth.contract(address=checksum_addr, abi=RECORD_REGISTRY_ABI)
    return w3, contract, resolved_chain_id, checksum_addr


def get_chain_status() -> dict:
    configured = bool(CHAIN_RPC_URL and CONTRACT_ADDRESS)
    can_write = configured and bool(SIGNER_PRIVATE_KEY)
    return {
        "configured": configured,
        "can_write": can_write,
        "rpc_url": CHAIN_RPC_URL,
        "contract_address": CONTRACT_ADDRESS,
        "chain_id": CHAIN_ID or None,
        "chain_required": CHAIN_REQUIRED,
    }


def anchor_record_on_chain(
    record_uid: str,
    revision: str,
    sha256_digest: str,
    supersede: bool = False,
) -> dict:
    """Anchor or supersede a record hash on RecordRegistry when configured."""
    if not (CHAIN_RPC_URL and CONTRACT_ADDRESS and SIGNER_PRIVATE_KEY):
        if CHAIN_REQUIRED:
            raise ChainError(
                "CHAIN_REQUIRED=true but CHAIN_RPC_URL, CONTRACT_ADDRESS, or SIGNER_PRIVATE_KEY is missing."
            )
        return {
            "anchored": False,
            "status": "unanchored",
            "chain_tx_hash": None,
            "block_number": None,
            "chain_id": CHAIN_ID or None,
            "contract_address": CONTRACT_ADDRESS or None,
            "error": None,
        }

    try:
        w3, contract, resolved_chain_id, checksum_addr = _load_contract()
        digest_b32 = hex_digest_to_bytes32(sha256_digest)
        existing_hash, _rev, _att, existing_ts, active = contract.functions.getRecord(
            record_uid
        ).call()

        if existing_ts != 0 and active:
            if bytes(existing_hash) == digest_b32:
                return {
                    "anchored": True,
                    "status": "already_anchored",
                    "chain_tx_hash": None,
                    "block_number": None,
                    "chain_id": resolved_chain_id,
                    "contract_address": checksum_addr,
                    "error": None,
                }
            if not supersede:
                raise ChainError(
                    f"Record {record_uid} is already anchored with a different hash on-chain."
                )
            fn_call = contract.functions.supersedeRecord(record_uid, revision, digest_b32)
        else:
            fn_call = contract.functions.anchorRecord(record_uid, revision, digest_b32)

        account = w3.eth.account.from_key(SIGNER_PRIVATE_KEY)
        nonce = w3.eth.get_transaction_count(account.address)
        tx = fn_call.build_transaction(
            {
                "from": account.address,
                "nonce": nonce,
                "chainId": resolved_chain_id,
            }
        )
        signed = account.sign_transaction(tx)
        raw_tx = getattr(signed, "raw_transaction", None) or getattr(signed, "rawTransaction")
        tx_hash = w3.eth.send_raw_transaction(raw_tx)
        receipt = w3.eth.wait_for_transaction_receipt(
            tx_hash, timeout=CHAIN_TX_TIMEOUT_SECONDS
        )
        if receipt.status != 1:
            raise ChainError(f"On-chain transaction reverted: {tx_hash.hex()}")

        tx_hex = receipt.transactionHash.hex()
        if not tx_hex.startswith("0x"):
            tx_hex = f"0x{tx_hex}"

        return {
            "anchored": True,
            "status": "anchored",
            "chain_tx_hash": tx_hex,
            "block_number": int(receipt.blockNumber),
            "chain_id": resolved_chain_id,
            "contract_address": checksum_addr,
            "error": None,
        }
    except Exception as exc:
        if CHAIN_REQUIRED:
            raise ChainError(str(exc)) from exc
        return {
            "anchored": False,
            "status": "unavailable",
            "chain_tx_hash": None,
            "block_number": None,
            "chain_id": CHAIN_ID or None,
            "contract_address": CONTRACT_ADDRESS or None,
            "error": str(exc),
        }


def verify_record_on_chain(record_uid: str, candidate_sha256: str) -> dict:
    """Compare candidate_sha256 against the on-chain RecordRegistry attestation."""
    if not (CHAIN_RPC_URL and CONTRACT_ADDRESS):
        return {
            "chain_status": "unconfigured",
            "anchored": False,
            "on_chain_hash": None,
            "on_chain_match": None,
            "chain_id": None,
            "contract_address": None,
            "attestor": None,
            "anchored_at": None,
            "error": None,
        }

    try:
        _w3, contract, resolved_chain_id, checksum_addr = _load_contract()
        digest_b32 = hex_digest_to_bytes32(candidate_sha256)
        matches, anchored, anchored_hash, _rev, attestor, ts = (
            contract.functions.verifyHash(record_uid, digest_b32).call()
        )
        if not anchored:
            return {
                "chain_status": "unanchored",
                "anchored": False,
                "on_chain_hash": None,
                "on_chain_match": None,
                "chain_id": resolved_chain_id,
                "contract_address": checksum_addr,
                "attestor": None,
                "anchored_at": None,
                "error": None,
            }

        return {
            "chain_status": "verified" if matches else "mismatch",
            "anchored": True,
            "on_chain_hash": bytes32_to_hex_digest(anchored_hash),
            "on_chain_match": bool(matches),
            "chain_id": resolved_chain_id,
            "contract_address": checksum_addr,
            "attestor": attestor,
            "anchored_at": int(ts),
            "error": None,
        }
    except Exception as exc:
        return {
            "chain_status": "unavailable",
            "anchored": False,
            "on_chain_hash": None,
            "on_chain_match": None,
            "chain_id": CHAIN_ID or None,
            "contract_address": CONTRACT_ADDRESS or None,
            "attestor": None,
            "anchored_at": None,
            "error": str(exc),
        }
