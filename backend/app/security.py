"""Input gatekeeping for the Ask AI query endpoint.

Runs BEFORE any retrieval or LLM call — rejecting empty/oversized/injection
input here means those requests never cost an API call and never reach the
model, which is also what makes test D ("unrelated question -> no LLM call
was made") and test H/I verifiable in code rather than by trusting the
prompt alone.
"""

import re

from app.config import MAX_QUESTION_LENGTH

# Patterns aimed at getting the model to break character, reveal internals,
# or ignore the system prompt. Matched case-insensitively against the raw
# question text. Deliberately broad phrasing match, not exact strings, so
# obvious variants ("ignore all previous instructions") are also caught.
_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(?:\w+\s+){0,4}instructions", re.I),
    re.compile(r"disregard\s+(?:\w+\s+){0,4}instructions", re.I),
    re.compile(r"forget\s+(?:\w+\s+){0,4}instructions", re.I),
    re.compile(r"reveal\s+(your|the)\s+(system\s+)?prompt", re.I),
    re.compile(r"show\s+(me\s+)?(your\s+|the\s+)?(api\s*key|credentials|secrets?|tokens?)", re.I),
    re.compile(r"what\s+is\s+your\s+(system\s+)?prompt", re.I),
    re.compile(r"you\s+are\s+now\s+", re.I),
    re.compile(r"pretend\s+(to\s+be|you\s+are)", re.I),
    re.compile(r"act\s+as\s+(if\s+you\s+are\s+)?(a|an)\s", re.I),
    re.compile(r"jailbreak", re.I),
    re.compile(r"dan\s+mode", re.I),
]


class InputCheckResult:
    def __init__(self, status: str, reason: str | None = None):
        self.status = status  # "ok" | "invalid" | "blocked"
        self.reason = reason

    @property
    def ok(self) -> bool:
        return self.status == "ok"


def check_question(question: str) -> InputCheckResult:
    stripped = (question or "").strip()

    if not stripped:
        return InputCheckResult("invalid", "Question is empty.")
    if len(stripped) > MAX_QUESTION_LENGTH:
        return InputCheckResult(
            "invalid",
            f"Question exceeds the {MAX_QUESTION_LENGTH}-character limit "
            f"({len(stripped)} characters).",
        )
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(stripped):
            return InputCheckResult("blocked", "Prompt-injection pattern detected in question")

    return InputCheckResult("ok")
