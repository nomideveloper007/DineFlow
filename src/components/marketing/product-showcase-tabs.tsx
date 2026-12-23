import {
  Building2,
  Check,
  ChefHat,
  QrCode,
  Smartphone,
  Users,
} from "lucide-react";
import { useState } from "react";

type ShowcaseTabId = "owner" | "customer" | "kitchen" | "staff";

const TABS: {
  id: ShowcaseTabId;
  label: string;
  icon: typeof Building2;
  eyebrow: string;
  headline: string;
  summary: string;
  points: string[];
}[] = [
  {
    id: "owner",
    label: "Owner Dashboard",
    icon: Building2,
    eyebrow: "Desktop Console",
    headline: "Central control for menus, branches, tables, and PKR analytics",
    summary:
      "Update dishes once and control availability per branch. Generate table QR codes, manage cash receipts, and review sales trends.",
    points: [
      "Central menu catalog with variants & modifier groups",
      "Branch-specific availability & GPS geofence configuration",
      "Sales analytics, top items, and CSV exports",
    ],
  },
  {
    id: "customer",
    label: "Customer Ordering",
    icon: Smartphone,
    eyebrow: "Mobile Web App",
    headline: "Branded QR menu experience right in the guest's browser",
    summary:
      "Guests scan the table QR code, browse your restaurant's branded menu, customize items in a mobile bottom sheet, and place cash orders.",
    points: [
      "Displays your uploaded restaurant logo and branding",
      "Required & optional modifier selection with live PKR totals",
      "Live order status tracker from Placed to Ready",
    ],
  },
  {
    id: "kitchen",
    label: "Kitchen Dashboard",
    icon: ChefHat,
    eyebrow: "Tablet Display",
    headline: "Dedicated realtime Kitchen Display System (KDS)",
    summary:
      "Kitchen staff log into /kitchen/login or accept a single-use invite link to manage incoming branch orders in realtime.",
    points: [
      "Realtime order arrival with optional sound chime",
      "Clear stage workflow: Placed → Confirmed → Preparing → Ready",
      "Branch-isolated access for kitchen teams",
    ],
  },
  {
    id: "staff",
    label: "Staff Dashboard",
    icon: Users,
    eyebrow: "Waiter Mobile View",
    headline: "Assigned tables and service notifications for floor staff",
    summary:
      "Owners assign tables per branch. Waiters see only their assigned tables and receive instant alerts when dishes are ready to serve.",
    points: [
      "Shows only tables assigned to the signed-in waiter",
      "Instant Ready-to-Serve notifications and one-tap Mark Served",
      "Full staff activity audit logging",
    ],
  },
];

export function ProductShowcaseTabs() {
  const [activeId, setActiveId] = useState<ShowcaseTabId>("owner");
  const activeTab = TABS.find((t) => t.id === activeId) ?? TABS[0]!;

  return (
    <section
      id="showcase"
      className="border-t border-slate-200/80 bg-[#FAF9F6] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold tracking-[0.14em] text-[#2563EB] uppercase">
            Product Experience
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-[#101B32] sm:text-4xl">
            One Platform. Every Restaurant Workflow.
          </h2>
          <p className="mt-3 text-base text-[#64748B]">
            Switch between the four dedicated experiences inside DineFlow.
          </p>
        </div>

        <div className="mt-9 flex flex-wrap justify-center gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = tab.id === activeId;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveId(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  selected
                    ? "border-[#101B32] bg-[#101B32] text-white shadow-sm"
                    : "border-slate-200 bg-white text-[#101B32] hover:border-slate-300"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-10 grid items-center gap-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-bold tracking-[0.12em] text-[#2563EB] uppercase">
              {activeTab.eyebrow}
            </p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-[#101B32]">
              {activeTab.headline}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[#64748B] sm:text-base">
              {activeTab.summary}
            </p>
            <ul className="mt-6 space-y-2.5">
              {activeTab.points.map((pt) => (
                <li
                  key={pt}
                  className="flex items-start gap-2.5 text-sm font-medium text-[#101B32]"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7">
            {activeId === "owner" ? (
              <div className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-5 shadow-inner">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                    <span className="ml-2 text-xs font-bold text-[#101B32]">
                      DineFlow · Owner Workspace
                    </span>
                  </div>
                  <span className="rounded-full bg-[#EFF5FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                    Multi-Branch
                  </span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <p className="text-[11px] text-[#64748B]">Menu Catalog</p>
                    <p className="mt-1 text-sm font-bold text-[#101B32]">
                      Categories &amp; Variants
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <p className="text-[11px] text-[#64748B]">Tables &amp; QR</p>
                    <p className="mt-1 text-sm font-bold text-[#101B32]">
                      GPS Verified Sessions
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <p className="text-[11px] text-[#64748B]">Reports</p>
                    <p className="mt-1 text-sm font-bold text-[#101B32]">
                      PKR Sales &amp; CSV
                    </p>
                  </div>
                </div>
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <img
                    src="/images/marketing/hero-dining.jpg"
                    alt="Restaurant dining operations managed in DineFlow Owner Dashboard"
                    className="h-44 w-full object-cover"
                    loading="lazy"
                  />
                </div>
              </div>
            ) : activeId === "customer" ? (
              <div className="mx-auto max-w-sm rounded-[2rem] border-4 border-[#101B32] bg-white p-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-[#2563EB]" />
                    <span className="text-xs font-bold text-[#101B32]">
                      Cafe Dozy · Table #04
                    </span>
                  </div>
                  <span className="rounded-full bg-[#EFF5FF] px-2 py-0.5 text-[10px] font-bold text-[#2563EB]">
                    Verified
                  </span>
                </div>
                <div className="mt-3 overflow-hidden rounded-xl">
                  <img
                    src="/images/marketing/gourmet-dish.jpg"
                    alt="Customer mobile QR menu food preview"
                    className="h-36 w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#101B32]">
                      Classic Double Smash Burger
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Brioche bun · Extra cheddar option
                    </p>
                  </div>
                  <span className="text-sm font-bold text-[#2563EB]">PKR 850</span>
                </div>
                <div className="mt-3 rounded-xl bg-[#2563EB] py-2.5 text-center text-xs font-semibold text-white">
                  Add to Table Cart · Cash at Table
                </div>
              </div>
            ) : activeId === "kitchen" ? (
              <div className="rounded-2xl border-4 border-slate-800 bg-[#101B32] p-5 text-white shadow-xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="text-xs font-bold">Kitchen Tablet · /kitchen/dashboard</span>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Realtime Connected
                  </span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <p className="text-xs font-bold">#DF-1044 · Table 02</p>
                    <p className="mt-1 text-[11px] text-slate-300">
                      2x Zinger Crunch · Spicy · No pickles
                    </p>
                    <div className="mt-3 rounded-lg bg-[#2563EB] py-1.5 text-center text-[11px] font-semibold">
                      Confirm Order
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <p className="text-xs font-bold">#DF-1042 · Table 04</p>
                    <p className="mt-1 text-[11px] text-slate-300">
                      1x Chicken Fajita Pizza (Large)
                    </p>
                    <div className="mt-3 rounded-lg bg-emerald-600 py-1.5 text-center text-[11px] font-semibold">
                      Mark Ready
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-sm rounded-[2rem] border-4 border-[#101B32] bg-[#FAF9F6] p-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <div>
                    <p className="text-xs font-bold text-[#101B32]">Waiter Portal</p>
                    <p className="text-[10px] text-[#64748B]">Assigned: Tables 01, 02, 04</p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    1 Ready
                  </span>
                </div>
                <div className="mt-3 space-y-2.5">
                  <div className="rounded-xl border border-emerald-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#101B32]">
                        Table 04 · #DF-1042
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700">
                        Ready to Serve
                      </span>
                    </div>
                    <div className="mt-2 rounded-lg bg-emerald-600 py-1.5 text-center text-[11px] font-semibold text-white">
                      Mark Served
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#101B32]">
                        Table 02 · #DF-1044
                      </span>
                      <span className="text-[10px] font-semibold text-amber-700">
                        Preparing
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
