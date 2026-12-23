import {
  ArrowRight,
  Building2,
  Check,
  ChefHat,
  QrCode,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function HeroShowcase() {
  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-slate-200/80 bg-[#FAF9F6] pt-10 pb-16 sm:pt-14 sm:pb-24 lg:pt-16 lg:pb-28"
    >
      {/* Subtle radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-0 h-[520px] w-[520px] rounded-full bg-blue-100/50 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* LEFT: Editorial Copy */}
          <div className="lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-[#EFF5FF] px-3.5 py-1.5 text-[11px] font-bold tracking-[0.14em] text-[#2563EB] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              The Future of Restaurant Management
            </p>

            <h1 className="mt-6 text-4xl font-bold tracking-[-0.03em] text-[#101B32] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.06]">
              Run Your Restaurant Smarter.{" "}
              <span className="text-[#2563EB]">Serve Every Guest Better.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#64748B] sm:text-lg">
              One connected platform for QR ordering, kitchen operations, staff management
              and restaurant growth.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-xl bg-[#2563EB] px-7 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1d4ed8]"
              >
                <a href="#demo">
                  Request a Demo
                  <ArrowRight className="ml-2 h-4 w-4" />
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 rounded-xl border-slate-300 bg-white px-7 text-sm font-semibold text-[#101B32] hover:bg-slate-50"
              >
                <a href="#features">Explore DineFlow</a>
              </Button>
            </div>

            {/* 3 Concise Product Benefits */}
            <div className="mt-9 grid gap-3 border-t border-slate-200/90 pt-7 sm:grid-cols-3">
              {[
                "No app download for guests",
                "Realtime kitchen & waiter sync",
                "Multi-branch PKR billing",
              ].map((benefit) => (
                <div key={benefit} className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFF5FF] text-[#2563EB]">
                    <Check className="h-3 w-3 stroke-[2.5]" />
                  </span>
                  <span className="text-xs font-medium leading-snug text-[#101B32]">
                    {benefit}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Layered Photography + Floating Software Surfaces */}
          <div className="relative lg:col-span-6">
            <div className="relative mx-auto max-w-xl lg:max-w-none">
              {/* Primary Restaurant Interior Photo */}
              <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl">
                <img
                  src="/images/marketing/hero-dining.jpg"
                  alt="Modern sunlit restaurant dining room connected with DineFlow"
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="absolute inset-0 rounded-3xl bg-gradient-to-t from-[#101B32]/40 via-transparent to-transparent pointer-events-none" />
              </div>

              {/* Floating Mobile QR Menu Mockup (bottom-left) */}
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl sm:absolute sm:-bottom-6 sm:-left-6 sm:mt-0 sm:w-64">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-1.5">
                    <QrCode className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span className="text-[11px] font-bold text-[#101B32]">
                      Table #04 · Verified
                    </span>
                  </div>
                  <span className="rounded-full bg-[#EFF5FF] px-2 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                    QR Menu
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-2.5">
                  <img
                    src="/images/marketing/gourmet-dish.jpg"
                    alt="Signature Smash Burger on DineFlow mobile menu"
                    className="h-12 w-12 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#101B32]">
                      Double Smash Burger
                    </p>
                    <p className="text-[11px] text-[#64748B]">Extra cheddar · Brioche</p>
                    <p className="mt-0.5 text-xs font-bold text-[#2563EB]">PKR 850</p>
                  </div>
                </div>
              </div>

              {/* Floating Kitchen Notification Card (top-right) */}
              <div className="mt-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-lg backdrop-blur sm:absolute sm:top-5 sm:-right-4 sm:mt-0 sm:w-64">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                      <ChefHat className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#101B32]">Order #DF-1042</p>
                      <p className="text-[10px] text-[#64748B]">Kitchen Display · Live</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Preparing
                  </span>
                </div>
              </div>

              {/* Floating Owner Dashboard Summary Pill (bottom-right) */}
              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#101B32] px-4 py-3 text-white shadow-xl sm:absolute sm:-right-3 sm:bottom-6 sm:mt-0">
                <div className="flex items-center gap-2.5">
                  <Building2 className="h-4 w-4 text-[#3B82F6]" />
                  <div>
                    <p className="text-[11px] font-semibold text-slate-300">
                      Owner Console
                    </p>
                    <p className="text-xs font-bold">Branches · Staff · Receipts</p>
                  </div>
                </div>
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
