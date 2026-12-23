import {
  BarChart3,
  Building2,
  Check,
  ChefHat,
  Clock,
  QrCode,
  Receipt,
  Users,
} from "lucide-react";

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="border-t border-slate-200/80 bg-[#FAF9F6] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl space-y-24 px-4 sm:px-6 lg:space-y-32 lg:px-8">
        {/* Section Intro */}
        <div className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.14em] text-[#2563EB] uppercase">
            Platform Capabilities
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-[#101B32] sm:text-4xl">
            Designed for Every Corner of Your Restaurant.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#64748B]">
            Each DineFlow module solves a real operational workflow — from table QR scan to
            kitchen prep, waiter coordination, and PKR reporting.
          </p>
        </div>

        {/* FEATURE 1 — QR CODE ORDERING (Image Left, Copy Right) */}
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="relative lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
              <img
                src="/images/marketing/qr-table-scan.jpg"
                alt="Guest scanning a DineFlow table QR code with a smartphone"
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
              />
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:absolute sm:-right-4 sm:-bottom-5 sm:mt-0 sm:w-64">
              <p className="text-[11px] font-bold text-[#2563EB] uppercase">
                Mobile Customization
              </p>
              <p className="mt-1 text-xs font-bold text-[#101B32]">
                Size, Add-ons &amp; Kitchen Notes
              </p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Live PKR total updates before guests confirm Cash at Table or Counter.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#2563EB]">
              <QrCode className="h-5 w-5" />
            </span>
            <p className="mt-4 text-xs font-bold tracking-[0.12em] text-[#2563EB] uppercase">
              01 · QR Code Ordering
            </p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-[#101B32] sm:text-3xl">
              Let Every Table Become a Digital Ordering Experience.
            </h3>
            <p className="mt-4 text-base leading-relaxed text-[#64748B]">
              Guests scan the table QR stand with their phone camera, verify their table
              session automatically, browse rich food photography, customize modifiers, and
              submit orders without downloading an app.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#101B32]">
              {[
                "Table-bound QR tokens with GPS presence verification",
                "Variant & required/optional modifier selection",
                "Persistent guest cart with cash checkout",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* FEATURE 2 — KITCHEN DISPLAY (Copy Left, Tablet Mockup Right) */}
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="order-2 lg:order-1 lg:col-span-5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#2563EB]">
              <ChefHat className="h-5 w-5" />
            </span>
            <p className="mt-4 text-xs font-bold tracking-[0.12em] text-[#2563EB] uppercase">
              02 · Kitchen Display System
            </p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-[#101B32] sm:text-3xl">
              From Customer Order to Kitchen. Instantly Connected.
            </h3>
            <p className="mt-4 text-base leading-relaxed text-[#64748B]">
              Incoming orders appear in realtime on your dedicated Kitchen Tablet interface
              with audio alerts, item modifiers, and one-tap stage transitions.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#101B32]">
              {[
                "Dedicated /kitchen/login and single-use staff invite links",
                "Clear workflow: Placed → Confirmed → Preparing → Ready",
                "Branch-isolated realtime order feed",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="rounded-3xl border border-slate-800 bg-[#101B32] p-5 text-white shadow-xl sm:p-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <div className="flex items-center gap-2">
                  <ChefHat className="h-4 w-4 text-[#3B82F6]" />
                  <span className="text-xs font-bold">Kitchen Display · Main Branch</span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Live Realtime
                </span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    order: "#DF-1044",
                    table: "Table 02",
                    stage: "New Order",
                    stageCls: "bg-blue-500/20 text-blue-300",
                    items: ["2x Zinger Crunch", "1x Mint Margarita"],
                  },
                  {
                    order: "#DF-1042",
                    table: "Table 04",
                    stage: "Preparing",
                    stageCls: "bg-amber-500/20 text-amber-300",
                    items: ["2x Smash Burger", "Extra Cheddar"],
                  },
                  {
                    order: "#DF-1039",
                    table: "Table 07",
                    stage: "Ready",
                    stageCls: "bg-emerald-500/20 text-emerald-300",
                    items: ["1x Fajita Pizza (L)", "1x Loaded Fries"],
                  },
                ].map((ticket) => (
                  <div
                    key={ticket.order}
                    className="rounded-2xl border border-white/10 bg-white/5 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{ticket.order}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${ticket.stageCls}`}>
                        {ticket.stage}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{ticket.table}</p>
                    <div className="mt-2.5 space-y-1 border-t border-white/10 pt-2 text-[11px] text-slate-200">
                      {ticket.items.map((it) => (
                        <p key={it}>{it}</p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* FEATURE 3 — STAFF MANAGEMENT (Visual Left, Copy Right) */}
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-md">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-xs font-bold text-[#101B32]">
                  Floor &amp; Table Assignments
                </span>
                <span className="rounded-full bg-[#EFF5FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                  Branch Scoped
                </span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-100 bg-[#FAF9F6] p-4">
                  <p className="text-xs font-bold text-[#101B32]">Ahmed · Waiter</p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">Main Branch</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {["Table 01", "Table 02", "Table 03"].map((t) => (
                      <span
                        key={t}
                        className="rounded-md border border-blue-200 bg-[#EFF5FF] px-2 py-0.5 text-[11px] font-semibold text-[#2563EB]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-[#FAF9F6] p-4">
                  <p className="text-xs font-bold text-[#101B32]">Ali · Waiter</p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">Main Branch</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {["Table 04", "Table 05"].map((t) => (
                      <span
                        key={t}
                        className="rounded-md border border-blue-200 bg-[#EFF5FF] px-2 py-0.5 text-[11px] font-semibold text-[#2563EB]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <span className="font-semibold">Table 04 order marked Ready</span>
                <span className="font-bold">Mark Served →</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#2563EB]">
              <Users className="h-5 w-5" />
            </span>
            <p className="mt-4 text-xs font-bold tracking-[0.12em] text-[#2563EB] uppercase">
              03 · Staff Management
            </p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-[#101B32] sm:text-3xl">
              Every Team Member. Clear Responsibilities.
            </h3>
            <p className="mt-4 text-base leading-relaxed text-[#64748B]">
              Assign specific tables to waiters, isolate kitchen and floor access by role,
              and track staff actions with full accountability.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#101B32]">
              {[
                "Visual table assignment and instant reassignment",
                "Mobile-first Waiter Dashboard showing assigned tables only",
                "Separate Kitchen Portal with single-use invitation links",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* FEATURE 4 — RESTAURANT MANAGEMENT (Copy Left, Food/Ops Visual Right) */}
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="order-2 lg:order-1 lg:col-span-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#2563EB]">
              <Building2 className="h-5 w-5" />
            </span>
            <p className="mt-4 text-xs font-bold tracking-[0.12em] text-[#2563EB] uppercase">
              04 · Restaurant &amp; Branch Management
            </p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-[#101B32] sm:text-3xl">
              Your Entire Restaurant Under Control.
            </h3>
            <p className="mt-4 text-base leading-relaxed text-[#64748B]">
              Maintain one central menu with gourmet photography, variants, and add-ons,
              while controlling item availability, tables, and GPS verification per branch.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#101B32]">
              {[
                "Central menu catalog with branch-specific availability",
                "Custom restaurant logo displayed across guest QR menus",
                "Strict multi-tenant isolation across every branch",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="order-1 relative lg:order-2 lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md">
              <img
                src="/images/marketing/gourmet-dish.jpg"
                alt="Restaurant dishes managed in the DineFlow central menu catalog"
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
              />
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg sm:absolute sm:-bottom-5 sm:-left-4 sm:mt-0 sm:w-64">
              <div className="flex items-center justify-between text-xs font-bold text-[#101B32]">
                <span>Branch Availability</span>
                <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Toggle items available or unavailable per branch in one click.
              </p>
            </div>
          </div>
        </div>

        {/* FEATURE 5 — PAYMENTS AND REPORTS (Visual Left, Copy Right) */}
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-md">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-[#2563EB]" />
                  <span className="text-xs font-bold text-[#101B32]">
                    Cash Receipt &amp; PKR Sales Summary
                  </span>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Paid · Cash
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-100 bg-[#FAF9F6] p-3.5">
                  <p className="text-[11px] text-[#64748B]">Cash at Table / Counter</p>
                  <p className="mt-1 text-base font-bold text-[#101B32]">PKR 2,450.00</p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-[#FAF9F6] p-3.5">
                  <p className="text-[11px] text-[#64748B]">Change Calculated</p>
                  <p className="mt-1 text-base font-bold text-[#2563EB]">PKR 550.00</p>
                </div>
              </div>
              {/* Clean Chart Bars */}
              <div className="mt-4 rounded-2xl border border-slate-100 bg-[#FAF9F6] p-4">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>Branch Sales &amp; Item Performance</span>
                  <span>CSV Export</span>
                </div>
                <div className="mt-3 flex h-16 items-end gap-2">
                  {[35, 55, 45, 78, 62, 90, 72].map((h, i) => (
                    <div
                      key={i}
                      style={{ height: `${h}%` }}
                      className="flex-1 rounded-t-md bg-[#2563EB]/85"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF5FF] text-[#2563EB]">
              <BarChart3 className="h-5 w-5" />
            </span>
            <p className="mt-4 text-xs font-bold tracking-[0.12em] text-[#2563EB] uppercase">
              05 · Payments &amp; Reports
            </p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight text-[#101B32] sm:text-3xl">
              Understand Every Order. Track Every Payment.
            </h3>
            <p className="mt-4 text-base leading-relaxed text-[#64748B]">
              Record cash at table or counter with server-validated totals, generate
              printable digital receipts, and monitor sales, top-selling dishes, and peak
              hours in PKR.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-[#101B32]">
              {[
                "Printable digital receipts using historical order snapshots",
                "Manager-controlled refund audit trail",
                "Date-range analytics and branch-scoped CSV exports",
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
