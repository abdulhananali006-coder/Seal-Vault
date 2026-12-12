import { FileText, ChevronRight } from "lucide-react";
import type { Citation } from "@/types";
import StatusBadge from "@/components/common/StatusBadge";
import { cn, shortHash } from "@/utils/format";

interface Props {
  citation: Citation;
  index: number;
  onInspect: (c: Citation) => void;
}

/**
 * A cited segment with its own verification status and retrieval scores.
 */
export default function SourceCard({ citation, index, onInspect }: Props) {
  const modified = citation.verification_status === "modified";
  const badgeStatus =
    citation.verification_status === "unknown"
      ? "pending"
      : citation.verification_status;

  return (
    <button
      onClick={() => onInspect(citation)}
      className={cn(
        "group flex w-full items-start gap-3 rounded-xl border bg-paper p-3 text-left transition-all duration-150 hover:shadow-card",
        modified
          ? "border-garnet/30 hover:border-garnet/50"
          : "border-line hover:border-[#cbd5e1]",
      )}
    >
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ivory text-[11px] font-semibold text-muted">
        {index}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <FileText className="h-3.5 w-3.5 shrink-0 text-muted" />
          <span className="truncate text-sm font-medium text-graphite">
            {citation.title}
          </span>
          {citation.segment_tampered && (
            <span className="chip bg-garnet-soft px-2 py-0.5 text-[10px] text-garnet">
              Segment altered
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="mono">{citation.segment_code}</span>
          {citation.section_heading && (
            <span className="max-w-[180px] truncate">
              {citation.section_heading}
            </span>
          )}
          {citation.revision && <span>Rev {citation.revision}</span>}
          {citation.score != null && citation.score > 0 && (
            <span className="mono text-[11px]">
              score {citation.score.toFixed(2)} (vec{" "}
              {(citation.vector_score ?? 0).toFixed(2)} · kw{" "}
              {(citation.keyword_score ?? 0).toFixed(2)})
            </span>
          )}
          {citation.sha256_digest && (
            <span className="mono">{shortHash(citation.sha256_digest, 8, 6)}</span>
          )}
        </div>
      </div>

      <StatusBadge status={badgeStatus} size="sm" />
      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}
