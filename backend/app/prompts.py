"""System prompt for the SealVault SOP & Compliance Evidence Copilot.

The actual prompt text lives in backend/prompts/ask_ai_system.txt (one file,
loaded verbatim) so Gemini and Grok are driven by the exact same rule set —
see llm_client.py, which sends this as the system message/instruction to
whichever provider LLM_PROVIDER selects.
"""

from pathlib import Path

_PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "ask_ai_system.txt"

ASK_AI_SYSTEM_PROMPT = _PROMPT_PATH.read_text(encoding="utf-8").strip()

# Exact refusal strings the prompt is instructed to reply with verbatim.
# The query pipeline matches on these (post-check) to set a precise status
# instead of trusting free-form text classification.
OUT_OF_SCOPE_MESSAGE = (
    "I can only answer questions related to documents uploaded to SealVault. "
    "Please ask a question about the available documents."
)
INSUFFICIENT_EVIDENCE_MESSAGE = (
    "I couldn't find sufficient information in the uploaded documents to "
    "answer this question."
)
