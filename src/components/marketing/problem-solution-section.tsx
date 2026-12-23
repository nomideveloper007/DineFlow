import { CheckCircle2, XCircle } from "lucide-react";

const TRADITIONAL_PAINS = [
  {
    title: "Manual ordering",
    detail: "Paper pads and verbal relays slow down service and miss item customizations.",
  },
  {
    title: "Miscommunication",
    detail: "Waiters and kitchen teams lose sync during peak dining hours.",
  },
  {
    title: "Disconnected operations",
    detail: "Menus, cash bills, and branch updates live in separate places.",
  },
  {
    title: "Difficult table coordination",
    detail: "No clear table ownership or live visibility into which orders are ready.",
  },
] as const;

const DINEFLOW_EXPERIENCE = [
  {
    title: "Digital QR ordering",
    detail: "Verified table QR codes let guests browse, customize, and order instantly.",
  },
  {
    title: "Connected kitchen",
    detail: "Orders stream in realtime to your Kitchen Display with clear prep stages.",
  },
  {
    title: "Organized staff",
    detail: "Waiters get dedicated table assignments and ready-to-serve alerts.",
  },
  {
    title: "Centralized restaurant operations",
    detail: "Control menus, branch availability, cash receipts, and PKR analytics in one place.",
  },
] as const;

export function ProblemSolutionSection() {
  return (
    <section id="solutions" className="bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.14em] text-[#2563EB] uppercase">
            Before &amp; After DineFlow
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-[#101B32] sm:text-4xl">
            Restaurant Operations Shouldn&apos;t Slow You Down.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#64748B]">
            See how replacing fragmented manual workflows with one connected platform changes
            every service shift.
          </p>
        </div>

        <div className="mt-12 grid overflow-hidden rounded-3xl border border-slate-200 lg:grid-cols-2">
          {/* LEFT: Traditional Restaurant */}
          <div className="border-b border-slate-200 bg-[#FAF9F6] p-8 sm:p-10 lg:border-r lg:border-b-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold tracking-wider text-rose-700 uppercase">
              Traditional Restaurant
            </div>
            <h3 className="mt-4 text-xl font-bold text-[#101B32]">
              Fragmented &amp; Manual Workflows
            </h3>

            <div className="mt-8 space-y-6">
              {TRADITIONAL_PAINS.map((item) => (
                <div key={item.title} className="flex items-start gap-3.5">
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
                  <div>
                    <p className="text-sm font-bold text-[#101B32]">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#64748B]">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: DineFlow Experience */}
          <div className="bg-[#101B32] p-8 text-white sm:p-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-[11px] font-bold tracking-wider text-[#3B82F6] uppercase">
              DineFlow Experience
            </div>
            <h3 className="mt-4 text-xl font-bold text-white">
              One Connected Dining Operation
            </h3>

            <div className="mt-8 space-y-6">
              {DINEFLOW_EXPERIENCE.map((item) => (
                <div key={item.title} className="flex items-start gap-3.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#3B82F6]" />
                  <div>
                    <p className="text-sm font-bold text-white">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-300">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
