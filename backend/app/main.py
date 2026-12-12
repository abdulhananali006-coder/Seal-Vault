from dotenv import load_dotenv

load_dotenv()

from contextlib import asynccontextmanager
import hashlib
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.db import get_connection, init_db
from app.ids import generate_record_id
from app.ingestion import ingest_document
from app.rate_limit import limiter
from app.routers.ask import router as ask_router
from app.routers.audit import router as audit_router
from app.routers.documents import router as documents_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    seed_sample_documents()
    yield


app = FastAPI(title="SealVault Backend", version="0.1.0", lifespan=lifespan)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, lambda request, exc: _rate_limited(request, exc))
app.add_middleware(SlowAPIMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ask_router, prefix="/api/v1", tags=["chat"])
app.include_router(documents_router, prefix="/api/v1", tags=["records"])
app.include_router(audit_router, prefix="/api/v1", tags=["audit"])

SAMPLE_DOCS_DIR = Path(__file__).resolve().parent.parent / "documents"

SEED_DOCUMENTS = [
    ("Clinical_Trial_Protocol.txt", "Clinical", "2.0"),
    ("Biosafety_Manual.txt", "Biosafety", "3.1"),
    ("Equipment_Calibration_SOP.txt", "Calibration", "1.4"),
]


def _rate_limited(request, exc):
    from fastapi.responses import JSONResponse

    return JSONResponse(
        status_code=429,
        content={"status": "error", "answer": "Too many requests — please slow down.", "sources": []},
    )


def seed_sample_documents() -> None:
    init_db()
    conn = get_connection()
    for filename, domain_tag, revision in SEED_DOCUMENTS:
        path = SAMPLE_DOCS_DIR / filename
        if not path.exists():
            continue
        data = path.read_bytes()
        sha256_digest = hashlib.sha256(data).hexdigest()
        already_indexed = conn.execute(
            "SELECT record_uid FROM artifacts WHERE sha256_digest = ? AND ingest_state = 'indexed'",
            (sha256_digest,),
        ).fetchone()
        if already_indexed:
            continue
        ingest_document(
            title=filename,
            domain_tag=domain_tag,
            revision=revision,
            data=data,
            original_filename=filename,
            record_uid=generate_record_id(),
        )


@app.get("/health")
def health():
    return {"status": "ok"}
