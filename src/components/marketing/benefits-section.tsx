const BENEFITS = [
  {
    num: "01",
    title: "Better customer ordering experience",
    description:
      "Guests browse visual menus at their own pace without waiting for printed menus or staff availability.",
  },
  {
    num: "02",
    title: "Organized kitchen operations",
    description:
      "Every incoming order arrives structured with variants, add-ons, and customer notes in realtime.",
  },
  {
    num: "03",
    title: "Clear staff responsibilities",
    description:
      "Table assignments and separate kitchen logins keep floor and kitchen teams focused on their work.",
  },
  {
    num: "04",
    title: "Better visibility into sales",
    description:
      "Track item performance, daily order volume, and peak dining hours using historical snapshots.",
  },
  {
    num: "05",
    title: "Connected restaurant branches",
    description:
      "Manage one central menu catalog while tailoring availability and permissions per branch.",
  },
  {
    num: "06",
    title: "Simplified cash management",
    description:
      "Record cash at table and cash at counter payments with change calculation and digital receipts.",
  },
] as const;

export function BenefitsSection() {
  return (
    <section
      id="benefits"
      className="border-t border-slate-200/80 bg-white py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          {/* LEFT: Editorial Heading & Food Photography */}
          <div className="lg:col-span-5">
            <p className="text-xs font-bold tracking-[0.14em] text-[#2563EB] uppercase">
              Operational Clarity
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-[#101B32] sm:text-4xl">
              More Than Software. A Better Way to Run Your Restaurant.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#64748B]">
              Built for owners who want calm, predictable service shifts and transparent
              records across every table and branch.
            </p>
            <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 shadow-sm">
              <img
                src="/images/marketing/gourmet-dish.jpg"
                alt="Freshly plated dishes served through DineFlow restaurant operations"
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
              />
            </div>
          </div>

          {/* RIGHT: Editorial Numbered List with Hairline Dividers */}
          <div className="divide-y divide-slate-200 border-y border-slate-200 lg:col-span-7">
            {BENEFITS.map((item) => (
              <div key={item.num} className="flex gap-5 py-6 sm:gap-7 sm:py-7">
                <span className="font-mono text-xs font-bold text-[#2563EB] pt-1">
                  {item.num}
                </span>
                <div>
                  <h3 className="text-lg font-bold text-[#101B32]">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
