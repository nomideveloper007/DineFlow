import { Link } from "@tanstack/react-router";
import { ArrowRight, Menu, UtensilsCrossed, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useViewerSession } from "@/lib/auth/client-auth";

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "Features", href: "#features" },
  { label: "Solutions", href: "#solutions" },
  { label: "Pricing", href: "#pricing" },
  { label: "About", href: "#about" },
  { label: "Contact", href: "#demo" },
] as const;

export function MarketingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const viewer = useViewerSession();
  const session = viewer.data;

  const dashboardRoute = session?.authenticated
    ? session.isPlatformAdmin
      ? "/super-admin/dashboard"
      : session.memberships.length > 0
        ? "/owner/dashboard"
        : null
    : null;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#home"
          className="flex items-center gap-2.5 text-slate-900 focus:outline-none"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <UtensilsCrossed className="h-4.5 w-4.5" />
          </span>
          <span className="text-lg font-bold tracking-tight">DineFlow</span>
        </a>

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-1 lg:flex"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100/80 hover:text-slate-900"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          {dashboardRoute ? (
            <Button asChild size="sm" variant="outline">
              <Link to={dashboardRoute}>
                Open Workspace
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : (
            <Button asChild size="sm" variant="ghost" className="text-slate-700">
              <Link to="/login">Login</Link>
            </Button>
          )}
          <Button asChild size="sm" variant="outline" className="border-slate-300">
            <a href="#demo">Request a Demo</a>
          </Button>
          <Button
            asChild
            size="sm"
            className="bg-blue-600 text-white shadow-xs hover:bg-blue-700"
          >
            <a href="#demo">
              Get Started
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </a>
          </Button>
        </div>

        <button
          type="button"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-4 shadow-lg lg:hidden">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
            {dashboardRoute ? (
              <Button asChild variant="outline" className="w-full justify-center">
                <Link to={dashboardRoute}>Open Workspace</Link>
              </Button>
            ) : (
              <Button asChild variant="outline" className="w-full justify-center">
                <Link to="/login">Login</Link>
              </Button>
            )}
            <Button
              asChild
              className="w-full justify-center bg-blue-600 text-white hover:bg-blue-700"
            >
              <a href="#demo" onClick={() => setMobileOpen(false)}>
                Request a Demo
              </a>
            </Button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
