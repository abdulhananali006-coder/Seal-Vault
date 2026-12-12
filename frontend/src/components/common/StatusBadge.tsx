import { ShieldCheck, ShieldAlert, Clock, Loader2, XCircle } from "lucide-react";
import type { VerificationStatus } from "@/types";
import { cn } from "@/utils/format";

interface Props {
  status: VerificationStatus;
  size?: "sm" | "md";
  variant?: "soft" | "dot";
}

const config: Record<
  VerificationStatus,
  { label: string; soft: string; Icon: typeof ShieldCheck; dot: string; spin?: boolean }
> = {
  verified: {
    label: "Verified",
    soft: "bg-emerald-soft text-emerald",
    dot: "bg-emerald",
    Icon: ShieldCheck,
  },
  modified: {
    label: "Modified",
    soft: "bg-garnet-soft text-garnet",
    dot: "bg-garnet",
    Icon: ShieldAlert,
  },
  pending: {
    label: "Pending",
    soft: "bg-ivory text-muted",
    dot: "bg-muted",
    Icon: Clock,
  },
  processing: {
    label: "Processing",
    soft: "bg-indigo-50 text-indigo",
    dot: "bg-indigo",
    Icon: Loader2,
    spin: true,
  },
  failed: {
    label: "Failed",
    soft: "bg-garnet-soft text-garnet",
    dot: "bg-garnet",
    Icon: XCircle,
  },
};

export default function StatusBadge({
  status,
  size = "md",
  variant = "soft",
}: Props) {
  const c = config[status];

  if (variant === "dot") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-graphite">
        <span className={cn("h-1.5 w-1.5 rounded-full", c.dot)} />
        {c.label}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "chip",
        c.soft,
        size === "sm" && "px-2 py-0.5 text-[11px]",
      )}
    >
      <c.Icon
        className={cn(size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5", c.spin && "animate-spin")}
      />
      {c.label}
    </span>
  );
}
