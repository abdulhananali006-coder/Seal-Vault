# SealVault — SOP & Compliance Evidence Copilot

**Source-integrity verification for regulated SOP and compliance Q&A**

SealVault is a full-stack Retrieval-Augmented Generation (RAG) workspace for healthcare and laboratory compliance teams. Every registered Standard Operating Procedure (SOP), protocol, and manual is fingerprinted with SHA-256 (`REC-<short-ulid>`). When the Evidence Copilot answers a question, the backend re-hashes each cited document on disk and compares it against the recorded digest, labelling every cited source as **Verified** or **Modified**.

## Objectives

Regulated laboratories and clinical teams rely on approved SOPs, protocols, and calibration manuals. A standard RAG chatbot cannot prove that the file behind an answer matches the approved version: silent edits go undetected.

SealVault aims to:

- answer compliance and SOP questions strictly from registered documents, with page/chunk citations;
- assign each registered document a server-generated `REC-<short-ulid>` identifier and SHA-256 fingerprint;
- re-verify each cited source at query time and surface a clear **Verified** or **Modified** status;
- demonstrate byte-level tamper detection and file comparison end to end;
- prepare for on-chain hash anchoring via a Solidity registry contract (`contracts/`).

## Implementation status

| Part | Status |
|---|---|
| RAG pipeline (ingestion, chunking, embeddings, retrieval, answer generation) | Implemented |
| SHA-256 hashing in browser and backend (`REC-<short-ulid>` seed IDs) | Implemented |
| Hash-based tamper detection and Verified / Modified status on cited sources | Implemented |
| Tamper demo, live file check, document comparison | Implemented |
| Authentication (Supabase: email/password and Google) | Implemented |
| On-chain hash registry (`contracts/contracts/RecordRegistry.sol`, Hardhat, `web3.py`) | **Implemented (optional in local dev)** |

## Sample Corpus (Healthcare / Lab Compliance)

On first startup, `backend/app/main.py` seeds three synthetic compliance documents from `backend/documents/` with server-generated `REC-<short-ulid>` IDs:

- `Clinical_Trial_Protocol.txt` (`Clinical`, v2.0)
- `Biosafety_Manual.txt` (`Biosafety`, v3.1)
- `Equipment_Calibration_SOP.txt` (`Calibration`, v1.4)

## Technologies

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS, React Router 6, lucide-react |
| Authentication | Supabase Auth and Postgres (`profiles` table) |
| Browser hashing | Web Crypto API (SHA-256) |
| Backend | Python, FastAPI, Uvicorn, Pydantic, slowapi |
| Storage | SQLite (`backend/data/vault.db`) and local file storage (`backend/storage/`) |
| Text extraction | pdfplumber, python-docx |
| Embeddings | Google Gemini `gemini-embedding-001` |
| Vector search | NumPy cosine similarity, with keyword fallback |
| Answer generation | Google Gemini, xAI Grok fallback |
| Backend hashing | Python `hashlib` (SHA-256) |
| Blockchain layer | Solidity (`RecordRegistry.sol`), Hardhat, `web3.py` |

## Architecture

```
Browser (React)  ──REST──▶  FastAPI backend  ──▶  SQLite + file storage
      │                          │
      └──▶ Supabase Auth         └──▶ Gemini (embeddings, answers) / Grok (fallback)
```

## Frontend Routes

| Route | Page |
|---|---|
| `/overview` (and `/`) | Overview dashboard |
| `/copilot` | Evidence Copilot (RAG Q&A with per-source verification) |
| `/vault` | Document Vault (registered SOPs, protocols, and manuals) |
| `/register` | Document registration & SHA-256 fingerprinting |
| `/audit` | Integrity & Audit Center (live check, tamper demo, audit view) |
| `/compare` | Local SHA-256 file comparison (no login required) |
| `/settings` | Profile & configuration |

## Setup and installation

### Prerequisites

- Python 3.11 or newer
- Node.js 18 or newer
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/) (required)
- A Supabase project for sign-in
- Optional: an xAI API key for the Grok fallback

### 1. Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env            # macOS/Linux: cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Check `http://localhost:8000/health`.

### 2. Frontend

```bash
cd frontend
npm install
copy .env.example .env            # macOS/Linux: cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

### 3. Smart Contract & Local Chain (Optional)

To run with live on-chain anchoring against a local Hardhat node:

```bash
cd contracts
npm install
npx hardhat test
npx hardhat node
```

In a second terminal, deploy `RecordRegistry`:

```bash
cd contracts
npm run deploy:local
```

Copy the printed contract address and a funded Hardhat test private key into `backend/.env` (`CHAIN_RPC_URL=http://127.0.0.1:8545`, `CONTRACT_ADDRESS=...`, `SIGNER_PRIVATE_KEY=...`, `CHAIN_ID=31337`) and `frontend/.env` (`VITE_CHAIN_RPC_URL=http://127.0.0.1:8545`, `VITE_CONTRACT_ADDRESS=...`). Leaving those blank runs SealVault cleanly in unanchored mode.

## License

MIT — see [LICENSE](LICENSE).
