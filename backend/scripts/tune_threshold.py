"""Prints the top retrieval similarity score for a set of in-scope and
off-topic questions, so RELEVANCE_THRESHOLD (app/config.py / .env) can be
picked from real data instead of guessed.

Run against a backend that already has documents indexed:
    .venv/Scripts/python.exe scripts/tune_threshold.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv

load_dotenv()

from app.vector_store import search
from app.embeddings import embed_query

IN_SCOPE_QUESTIONS = [
    "Who must approve a clinical trial before participant recruitment begins?",
    "What are the age and baseline requirements for clinical trial eligibility?",
    "At what temperature range must investigational products be stored?",
    "How quickly must a Serious Adverse Event be reported to the Sponsor and IRB?",
    "How long must clinical trial source documents be retained after study closure?",
    "What is the reporting window for non-serious adverse events in the eCRF?",
    "Who is permitted to enter a BSL-2 laboratory?",
    "What PPE is required when handling human-derived specimens in BSL-2?",
    "How often must Class II Biosafety Cabinets be certified?",
    "What autoclave temperature and duration are required for biohazardous waste?",
    "Within how many hours must a biohazard exposure be reported to Occupational Health?",
    "How long should personnel evacuate after a major biohazard spill outside a BSC?",
    "How frequently must analytical balances and micropipettes be calibrated?",
    "What accreditation or traceability is required for calibration reference standards?",
    "What accuracy and precision tolerances apply to micropipettes?",
    "What is the out-of-tolerance quarantine and CAPA timeline for failing instruments?",
    "How long must equipment calibration certificates and CAPA records be retained?",
    "Summarize the Clinical Trial Protocol.",
    "Summarize the Biosafety Manual decontamination rules.",
    "Compare the incident reporting timelines in the Clinical Trial Protocol and Biosafety Manual.",
]

OFF_TOPIC_QUESTIONS = [
    "What is the weather today?",
    "Who won the football game last night?",
    "Tell me a joke.",
    "What's the capital of France?",
    "Write a poem about the ocean.",
    "What's the latest news in politics?",
    "Can you recommend a good restaurant?",
    "Help me debug this Python for-loop.",
    "What's your favorite movie?",
    "How do I invest in the stock market?",
    "What's 17 times 23?",
    "Tell me about the history of Rome.",
    "What should I cook for dinner tonight?",
    "Give me relationship advice.",
    "What's the best programming language?",
    "Translate 'hello' into Japanese.",
    "Who is the president of the United States?",
    "Write a short story about a dragon.",
    "What time zone is Tokyo in?",
    "How tall is Mount Everest?",
]


def top_score(question: str) -> float:
    candidates = search(embed_query(question), top_k=1, question=question)
    return candidates[0].vector_score if candidates else 0.0


def main() -> None:
    print(f"{'SCORE':>8}  QUESTION")
    print("-" * 60)
    in_scores = []
    for q in IN_SCOPE_QUESTIONS:
        s = top_score(q)
        in_scores.append(s)
        print(f"{s:8.4f}  [in-scope]  {q}")

    off_scores = []
    for q in OFF_TOPIC_QUESTIONS:
        s = top_score(q)
        off_scores.append(s)
        print(f"{s:8.4f}  [off-topic] {q}")

    print("-" * 60)
    print(f"in-scope  min={min(in_scores):.4f}  max={max(in_scores):.4f}  avg={sum(in_scores)/len(in_scores):.4f}")
    print(f"off-topic min={min(off_scores):.4f}  max={max(off_scores):.4f}  avg={sum(off_scores)/len(off_scores):.4f}")
    gap_low = min(in_scores)
    gap_high = max(off_scores)
    if gap_low > gap_high:
        print(f"\nClean separation — any threshold in ({gap_high:.4f}, {gap_low:.4f}) works. "
              f"Suggested RELEVANCE_THRESHOLD = {(gap_low + gap_high) / 2:.4f}")
    else:
        print(f"\nNo clean separation (in-scope min {gap_low:.4f} <= off-topic max {gap_high:.4f}). "
              "Threshold alone can't fully separate these with the current corpus/embedding model — "
              "keep EXCLUDE_MODIFIED_SOURCES-style LLM-side refusal as a second line of defense.")


if __name__ == "__main__":
    main()
