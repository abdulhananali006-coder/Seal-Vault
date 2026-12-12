"""Text and structure extraction for PDF, DOCX, TXT, and MD uploads.

Preserves real 1-based page numbers for PDFs and uses null page_num plus
section headings and line/paragraph ranges for non-paginated formats.
"""

import io
import re
from dataclasses import dataclass
from pathlib import Path


@dataclass
class ExtractedBlock:
    page_num: int | None
    section_heading: str
    line_range: str
    text: str


_MD_HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.+?)\s*$")
_SOP_LEADIN_RE = re.compile(r"^([A-Z][A-Za-z0-9\s\-()/&]{2,60})\.\s+\S")


def extract_blocks(data: bytes, filename: str) -> list[ExtractedBlock]:
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        return _extract_pdf(data)
    if ext == ".docx":
        return _extract_docx(data)
    if ext in (".txt", ".md", ".markdown"):
        return _extract_txt(data)
    raise ValueError(f"Unsupported file type: {ext or '(none)'}")


def _infer_heading(text: str, current_heading: str) -> str:
    first_line = text.splitlines()[0].strip() if text else ""
    md = _MD_HEADING_RE.match(first_line)
    if md:
        return md.group(1).strip()
    lead = _SOP_LEADIN_RE.match(first_line)
    if lead:
        return lead.group(1).strip()
    if 3 <= len(first_line) <= 72 and len(text.splitlines()) == 1 and not first_line.endswith("."):
        return first_line
    return current_heading


def _extract_pdf(data: bytes) -> list[ExtractedBlock]:
    import pdfplumber

    blocks: list[ExtractedBlock] = []
    current_heading = ""
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for i, page in enumerate(pdf.pages):
            parts: list[str] = []
            text = (page.extract_text() or "").strip()
            if text:
                parts.append(text)
            for table in page.extract_tables() or []:
                for row in table:
                    cells = [str(c).strip() for c in row if c and str(c).strip()]
                    if cells:
                        parts.append(" | ".join(cells))
            page_text = "\n".join(parts).strip()
            if page_text:
                current_heading = _infer_heading(page_text, current_heading)
                line_count = len(page_text.splitlines())
                blocks.append(
                    ExtractedBlock(
                        page_num=i + 1,
                        section_heading=current_heading,
                        line_range=f"1-{line_count}" if line_count else "",
                        text=page_text,
                    )
                )

    if not blocks:
        raise ValueError(
            "No readable text found; this looks like a scanned document "
            "(image-only PDF with no extractable text layer)."
        )
    return blocks


def _extract_docx(data: bytes) -> list[ExtractedBlock]:
    from docx import Document as DocxDocument

    doc = DocxDocument(io.BytesIO(data))
    blocks: list[ExtractedBlock] = []
    current_heading = ""
    para_num = 0
    for para in doc.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        para_num += 1
        style_name = getattr(getattr(para, "style", None), "name", "") or ""
        if style_name.lower().startswith("heading"):
            current_heading = text
        else:
            current_heading = _infer_heading(text, current_heading)
        blocks.append(
            ExtractedBlock(
                page_num=None,
                section_heading=current_heading,
                line_range=f"P{para_num}",
                text=text,
            )
        )

    for t_idx, table in enumerate(doc.tables, start=1):
        rows_text = []
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if cells:
                rows_text.append(" | ".join(cells))
        if rows_text:
            blocks.append(
                ExtractedBlock(
                    page_num=None,
                    section_heading=current_heading,
                    line_range=f"T{t_idx}",
                    text="\n".join(rows_text),
                )
            )

    if not blocks:
        raise ValueError("No readable text found in this document.")
    return blocks


def _extract_txt(data: bytes) -> list[ExtractedBlock]:
    raw = data.decode("utf-8", errors="ignore").replace("\r\n", "\n")
    lines = raw.split("\n")

    blocks: list[ExtractedBlock] = []
    current_heading = ""
    buf: list[str] = []
    start_line: int | None = None

    def flush(end_line: int) -> None:
        nonlocal buf, start_line, current_heading
        if not buf or start_line is None:
            buf = []
            start_line = None
            return
        para_text = "\n".join(buf).strip()
        if para_text:
            current_heading = _infer_heading(para_text, current_heading)
            blocks.append(
                ExtractedBlock(
                    page_num=None,
                    section_heading=current_heading,
                    line_range=f"{start_line}-{end_line}",
                    text=para_text,
                )
            )
        buf = []
        start_line = None

    for idx, line in enumerate(lines, start=1):
        if not line.strip():
            flush(idx - 1)
        else:
            if start_line is None:
                start_line = idx
            buf.append(line.strip())
    flush(len(lines))

    if not blocks:
        raise ValueError("No readable text found in this document.")
    return blocks
