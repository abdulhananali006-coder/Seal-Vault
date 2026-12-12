import { cn } from "@/utils/format";

interface Props {
  size?: number;
  className?: string;
}

/**
 * SealVault mark — a hexagonal compliance seal with a teal verification check.
 */
export default function Logo({ size = 28, className }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#0F172A" />
      <path
        d="M16 5.5 24.5 9.8v6.7c0 5-3.6 8.8-8.5 10-4.9-1.2-8.5-5-8.5-10V9.8L16 5.5Z"
        fill="#1D4ED8"
        stroke="#93C5FD"
        strokeWidth="1.2"
      />
      <path
        d="M12.2 16.2l2.6 2.6 5-5.2"
        stroke="#5EEAD4"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
