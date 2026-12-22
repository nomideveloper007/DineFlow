import { Link, useLocation } from "@tanstack/react-router";
import { BookOpen, Eye, FolderTree, LayoutGrid, SlidersHorizontal, Store } from "lucide-react";
import { cn } from "@/lib/utils";

const MENU_TABS = [
  { label: "Dashboard", to: "/owner/menu", icon: LayoutGrid, exact: true },
  { label: "Categories", to: "/owner/menu/categories", icon: FolderTree, exact: true },
  { label: "Menu Items", to: "/owner/menu/items", icon: BookOpen, exact: true },
  { label: "Modifiers", to: "/owner/menu/modifiers", icon: SlidersHorizontal, exact: true },
  { label: "Branch Availability", to: "/owner/menu/availability", icon: Store, exact: true },
  { label: "Preview", to: "/owner/menu/preview", icon: Eye, exact: true },
] as const;

export function MenuSubnav() {
  const location = useLocation();

  return (
    <nav
      aria-label="Menu management sections"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1.5 shadow-2xs"
    >
      {MENU_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = location.pathname === tab.to;
        return (
          <Link
            key={tab.to}
            to={tab.to}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors",
              active
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
