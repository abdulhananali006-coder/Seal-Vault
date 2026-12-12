import { useLocation, useNavigate } from "react-router-dom";
import {
  Menu,
  Search,
  Bell,
  Command,
  ShieldCheck,
} from "lucide-react";
import { titleForPath } from "./navItems";
import { useAuth } from "@/context/AuthContext";

interface Props {
  onOpenMobile: () => void;
  onOpenCommand: () => void;
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Topbar({ onOpenMobile, onOpenCommand }: Props) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const title = titleForPath(pathname);
  const displayName =
    profile?.full_name || user?.email?.split("@")[0] || "User";

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-ivory/85 px-4 backdrop-blur-xl lg:px-7">
      <button
        onClick={onOpenMobile}
        className="btn-ghost h-9 w-9 rounded-lg p-0 lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Brand / console header */}
      <div className="hidden items-center gap-2 sm:flex">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo text-white">
          <ShieldCheck className="h-3.5 w-3.5" />
        </span>
        <span className="text-sm font-semibold tracking-tight text-graphite">
          SealVault
        </span>
        <span className="hidden text-xs text-muted md:inline">
          SOP &amp; Compliance Console
        </span>
      </div>

      {/* Breadcrumb */}
      <div className="hidden items-center gap-2 text-sm text-muted md:flex">
        <span className="text-line">/</span>
        <span className="font-medium text-graphite">{title}</span>
      </div>

      {/* Command palette trigger */}
      <button
        onClick={onOpenCommand}
        className="group ml-auto flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm text-muted transition-colors hover:border-[#dcdbd4] hover:bg-ivory sm:min-w-[220px]"
      >
        <Search className="h-4 w-4" />
        <span className="hidden flex-1 text-left sm:block">Search…</span>
        <kbd className="hidden items-center gap-0.5 rounded-md border border-line bg-ivory px-1.5 py-0.5 text-[11px] text-muted sm:flex">
          <Command className="h-3 w-3" />K
        </kbd>
      </button>

      <button
        className="btn-ghost relative h-9 w-9 rounded-lg p-0"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-garnet" />
      </button>

      <button
        onClick={() => navigate("/settings")}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo text-[13px] font-semibold text-white"
        aria-label="Profile"
      >
        {initialsOf(displayName)}
      </button>
    </header>
  );
}