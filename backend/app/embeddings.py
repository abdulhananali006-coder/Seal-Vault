"""Embedding generation for the RAG pipeline.

Always uses Gemini's embedding model, independent of which provider
(Gemini or Grok) is configured to generate the final answer — xAI's Grok
API has no embeddings endpoint, so embedding and generation are decoupled
by design.
"""

import os

import google.generativeai as genai

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "models/gemini-embedding-001")

_configured = False


def _ensure_configured() -> None:
    global _configured
    if not _configured:
        genai.configure(api_key=os.environ["GEMINI_API_KEY"])
        _configured = True


def embed_documents(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    _ensure_configured()
    result = genai.embed_content(
        model=EMBEDDING_MODEL, content=texts, task_type="retrieval_document"
    )
    return result["embedding"]


def embed_query(text: str) -> list[float]:
    _ensure_configured()
    result = genai.embed_content(
        model=EMBEDDING_MODEL, content=text, task_type="retrieval_query"
    )
    return result["embedding"]
