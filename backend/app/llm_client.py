"""Provider-agnostic LLM client for the SealVault Evidence Copilot."""

import os

from app.config import LLM_MAX_OUTPUT_TOKENS, LLM_TEMPERATURE, LLM_TIMEOUT_SECONDS
from app.prompts import ASK_AI_SYSTEM_PROMPT
from app.schemas import RetrievedSegment


class LLMError(Exception):
    """Raised when no configured provider could produce an answer."""


def _format_context(segments: list[RetrievedSegment]) -> str:
    if not segments:
        return "No document context was retrieved for this question."
    parts = []
    for s in segments:
        loc = [f"Record: {s.record_title}", f"ID: {s.record_uid}"]
        if s.section_heading:
            loc.append(f"Section: {s.section_heading}")
        if s.page_num is not None:
            loc.append(f"Page: {s.page_num}")
        if s.line_range:
            loc.append(f"Lines: {s.line_range}")
        loc.append(f"Segment: {s.segment_code}")

        integrity = ""
        if s.verification_status == "modified":
            seg_flag = (
                " (this segment changed)"
                if s.segment_code in s.changed_segments
                else ""
            )
            integrity = f" | Integrity: MODIFIED since registration{seg_flag}"

        parts.append(f"[{' | '.join(loc)}{integrity}]\n{s.text}")
    return "\n\n".join(parts)


def _build_user_message(question: str, segments: list[RetrievedSegment]) -> str:
    return (
        f"Retrieved document context:\n{_format_context(segments)}\n\n"
        f"User question: {question}"
    )


def _call_gemini(question: str, segments: list[RetrievedSegment]) -> str:
    import google.generativeai as genai

    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise LLMError("GEMINI_API_KEY is not configured")

    genai.configure(api_key=api_key)
    model = genai.GenerativeModel(
        model_name=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
        system_instruction=ASK_AI_SYSTEM_PROMPT,
    )
    response = model.generate_content(
        _build_user_message(question, segments),
        generation_config=genai.types.GenerationConfig(
            temperature=LLM_TEMPERATURE,
            max_output_tokens=LLM_MAX_OUTPUT_TOKENS,
        ),
        request_options={"timeout": LLM_TIMEOUT_SECONDS},
    )
    return response.text


def _call_grok(question: str, segments: list[RetrievedSegment]) -> str:
    from openai import OpenAI

    api_key = os.environ.get("XAI_API_KEY")
    if not api_key:
        raise LLMError("XAI_API_KEY is not configured")

    client = OpenAI(api_key=api_key, base_url="https://api.x.ai/v1", timeout=LLM_TIMEOUT_SECONDS)
    completion = client.chat.completions.create(
        model=os.getenv("GROK_MODEL", "grok-2-latest"),
        messages=[
            {"role": "system", "content": ASK_AI_SYSTEM_PROMPT},
            {"role": "user", "content": _build_user_message(question, segments)},
        ],
        temperature=LLM_TEMPERATURE,
        max_tokens=LLM_MAX_OUTPUT_TOKENS,
        timeout=LLM_TIMEOUT_SECONDS,
    )
    return completion.choices[0].message.content


def _call(provider: str, question: str, segments: list[RetrievedSegment]) -> str:
    if provider == "gemini":
        return _call_gemini(question, segments)
    if provider == "grok":
        return _call_grok(question, segments)
    raise LLMError(f"Unsupported LLM_PROVIDER: {provider!r} (expected 'gemini' or 'grok')")


def generate_answer(question: str, segments: list[RetrievedSegment]) -> tuple[str, str]:
    """Returns (answer_text, provider_actually_used)."""
    primary = os.getenv("LLM_PROVIDER", "gemini").lower()
    if primary not in ("gemini", "grok"):
        raise LLMError(f"Unsupported LLM_PROVIDER: {primary!r} (expected 'gemini' or 'grok')")
    fallback = "grok" if primary == "gemini" else "gemini"

    try:
        return _call(primary, question, segments), primary
    except Exception as primary_exc:  # noqa: BLE001
        fallback_key_env = "XAI_API_KEY" if fallback == "grok" else "GEMINI_API_KEY"
        if not os.environ.get(fallback_key_env):
            raise LLMError(
                f"{primary} failed ({primary_exc}) and no fallback provider is configured"
            ) from primary_exc
        try:
            return _call(fallback, question, segments), fallback
        except Exception as fallback_exc:  # noqa: BLE001
            raise LLMError(
                f"Both providers failed — {primary}: {primary_exc}; {fallback}: {fallback_exc}"
            ) from fallback_exc
