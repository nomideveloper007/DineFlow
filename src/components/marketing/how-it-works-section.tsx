import { ChefHat, QrCode, Receipt, Smartphone } from "lucide-react";

const STAGES = [
  {
    num: "01",
    label: "Scan",
    title: "Customer scans the table QR code.",
    description:
      "Verified table tokens connect the guest directly to their exact table and branch.",
    icon: QrCode,
  },
  {
    num: "02",
    label: "Order",
    title: "Customer explores the menu and places an order.",
    description:
      "Guests browse food photography, pick variants and add-ons, and checkout in seconds.",
    icon: Smartphone,
  },
  {
    num: "03",
    label: "Prepare",
    title: "Kitchen receives and prepares the order.",
    description:
      "Live Kitchen Display highlights modifiers, special instructions, and preparation stages.",
    icon: ChefHat,
  },
  {
    num: "04",
    label: "Serve",
    title: "Staff manages service and payment.",
    description:
      "Assigned waiters serve ready dishes and record cash at table or counter with digital receipts.",
    icon: Receipt,
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="border-t border-slate-200/80 bg-white py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold tracking-[0.14em] text-[#2563EB] uppercase">
            How It Works
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-[#101B32] sm:text-4xl">
            Four Connected Stages. Zero Friction.
          </h2>
        </div>

        {/* Horizontal timeline on desktop, vertical on mobile */}
        <div className="relative mt-14">
          {/* Desktop horizontal connector line */}
          <div
            aria-hidden="true"
            className="absolute top-6 right-12 left-12 hidden h-px bg-slate-200 lg:block"
          />

          <div className="grid gap-10 lg:grid-cols-4 lg:gap-8">
            {STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              return (
                <div
                  key={stage.num}
                  className="relative flex gap-5 lg:flex-col lg:gap-0"
                >
                  {/* Mobile vertical connector */}
                  {idx < STAGES.length - 1 ? (
                    <div
                      aria-hidden="true"
                      className="absolute top-12 bottom-[-2.5rem] left-6 w-px bg-slate-200 lg:hidden"
                    />
                  ) : null}

                  <div className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-blue-200 bg-[#EFF5FF] text-[#2563EB] shadow-2xs">
                    <Icon className="h-5 w-5" />
                  </div>

                  <div className="lg:mt-6">
                    <p className="text-xs font-bold tracking-[0.12em] text-[#2563EB] uppercase">
                      {stage.num} — {stage.label}
                    </p>
                    <h3 className="mt-2 text-lg font-bold text-[#101B32]">
                      {stage.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                      {stage.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
