import {
  LayoutDashboard,
  Sparkles,
  FolderLock,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export interface NavGroup {
  heading: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    heading: "Console",
    items: [
      { label: "Overview", to: "/overview", icon: LayoutDashboard },
      { label: "Evidence Copilot", to: "/copilot", icon: Sparkles },
      { label: "Document Vault", to: "/vault", icon: FolderLock },
    ],
  },
  {
    heading: "Integrity & Audit",
    items: [
      { label: "Audit Center", to: "/audit", icon: ShieldCheck },
    ],
  },
];

export const allNavItems: NavItem[] = navGroups.flatMap((g) => g.items);

const titleMap: Record<string, string> = {
  "/": "Overview",
  "/overview": "Overview",
  "/copilot": "Evidence Copilot",
  "/vault": "Document Vault",
  "/register": "Register Document",
  "/audit": "Audit Center",
  "/settings": "Settings",
};

export function titleForPath(pathname: string): string {
  if (titleMap[pathname]) return titleMap[pathname];
  const match = allNavItems.find(
    (i) => i.to !== "/overview" && pathname.startsWith(i.to),
  );
  return match?.label ?? "Console";
}
