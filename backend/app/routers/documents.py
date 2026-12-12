"""Records (SOPs, protocols, manuals) CRUD, reindex, anchor, and verification endpoints."""

from fastapi import APIRouter, Form, HTTPException, UploadFile

from app.chain import ChainError
from app.db import get_connection
from app.ingestion import (
    anchor_existing_record,
    delete_document,
    get_revision_history,
    ingest_document,
    reindex_document,
)
from app.schemas import IngestResponse, IntegrityCheckItem, RecordDetail
from app.verification import verify_record

router = APIRouter()


def _load_record(record_uid: str) -> RecordDetail | None:
    conn = get_connection()
    row = conn.execute(
        """
        SELECT record_uid, title, domain_tag, revision, ingest_state, error,
               chunk_count, created_at, description, created_by, byte_size, sha256_digest
        FROM artifacts
        WHERE record_uid = ?
        """,
        (record_uid,),
    ).fetchone()
    if not row:
        return None
    verif = verify_record(row["record_uid"], persist=False)
    revisions = get_revision_history(row["record_uid"])
    return RecordDetail(
        record_uid=row["record_uid"],
        title=row["title"],
        domain_tag=row["domain_tag"],
        revision=row["revision"],
        ingest_state=row["ingest_state"],
        error=row["error"],
        chunk_count=row["chunk_count"],
        created_at=row["created_at"],
        description=row["description"],
        created_by=row["created_by"],
        byte_size=row["byte_size"],
        sha256_digest=row["sha256_digest"],
        verification_status=verif["status"],
        changed_segments=verif["changed_segments"],
        chain_status=verif["chain_status"],
        on_chain_hash=verif["on_chain_hash"],
        chain_tx_hash=verif["chain_tx_hash"],
        block_number=verif["block_number"],
        chain_id=verif["chain_id"],
        contract_address=verif["contract_address"],
        revisions=revisions,
    )


@router.post("/records", response_model=IngestResponse)
async def upload_record(
    file: UploadFile,
    title: str = Form(...),
    domain_tag: str = Form("General"),
    revision: str = Form("1.0"),
    description: str = Form(""),
    created_by: str = Form(""),
):
    data = await file.read()
    result = ingest_document(
        title=title,
        domain_tag=domain_tag,
        revision=revision,
        data=data,
        original_filename=file.filename or title,
        description=description,
        created_by=created_by,
        record_uid=None,
    )
    if result["ingest_state"] == "duplicate":
        raise HTTPException(status_code=409, detail=result["error"])
    if result["ingest_state"] == "failed":
        raise HTTPException(status_code=422, detail=result["error"])
    return IngestResponse(**result)


@router.get("/records", response_model=list[RecordDetail])
def list_records():
    conn = get_connection()
    rows = conn.execute(
        "SELECT record_uid FROM artifacts ORDER BY created_at DESC"
    ).fetchall()
    records = []
    for row in rows:
        rec = _load_record(row["record_uid"])
        if rec is not None:
            records.append(rec)
    return records


@router.get("/records/{record_uid}", response_model=RecordDetail)
def get_record(record_uid: str):
    rec = _load_record(record_uid)
    if not rec:
        raise HTTPException(status_code=404, detail="Record not found")
    return rec


@router.delete("/records/{record_uid}")
def remove_record(record_uid: str):
    if not delete_document(record_uid):
        raise HTTPException(status_code=404, detail="Record not found")
    return {"record_uid": record_uid, "deleted": True}


@router.post("/records/{record_uid}/reindex", response_model=IngestResponse)
def reindex(record_uid: str):
    try:
        result = reindex_document(record_uid)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    if result["ingest_state"] == "failed":
        raise HTTPException(status_code=422, detail=result["error"])
    return IngestResponse(**result)


@router.post("/records/{record_uid}/anchor", response_model=RecordDetail)
def anchor_record(record_uid: str):
    try:
        anchor = anchor_existing_record(record_uid)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ChainError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if anchor.get("error"):
        raise HTTPException(status_code=502, detail=anchor["error"])
    rec = _load_record(record_uid)
    if not rec:
        raise HTTPException(status_code=404, detail="Record not found")
    return rec


@router.post("/records/{record_uid}/verify", response_model=IntegrityCheckItem)
def verify(record_uid: str):
    result = verify_record(record_uid, persist=True)
    if result["status"] == "unknown" and not result["record_title"]:
        raise HTTPException(status_code=404, detail="Record not found")
    return IntegrityCheckItem(**result)
