import { ChevronDown } from "lucide-react";
import { useState } from "react";

const FAQS = [
  {
    q: "What is DineFlow?",
    a: "DineFlow is a multi-restaurant SaaS platform that connects QR table ordering, digital menu management, a realtime kitchen display system, waiter table assignments, cash payment tracking, and branch analytics in one system.",
  },
  {
    q: "How does QR ordering work?",
    a: "Each table has a unique QR code generated in DineFlow. When a guest scans it, DineFlow verifies the table session and branch location, then opens your digital menu so the guest can customize items and place an order directly.",
  },
  {
    q: "Do customers need to install an app?",
    a: "No. Customers simply scan the table QR code with their smartphone camera and order directly in their mobile browser.",
  },
  {
    q: "Can I manage multiple branches?",
    a: "Yes. You maintain one central menu catalog and configure branch-specific item availability, tables, staff permissions, and analytics for each authorized branch.",
  },
  {
    q: "Can I assign tables to waiters?",
    a: "Yes. Restaurant owners and managers can assign specific tables to individual waiters per branch. Waiters sign into their own mobile dashboard and see only orders for their assigned tables.",
  },
  {
    q: "Does DineFlow provide a separate kitchen dashboard?",
    a: "Yes. Kitchen staff receive dedicated login credentials or single-use invitation links for the Kitchen Portal, where they receive realtime branch orders and manage preparation stages.",
  },
  {
    q: "Can customers pay cash?",
    a: "Yes. Customers can select Cash at Table or Cash at Counter at checkout, and staff record payments, calculate change, and issue digital or printable receipts.",
  },
  {
    q: "How do I get started?",
    a: "Submit a demo request using the form below. Our team will walk you through the platform and provision your restaurant workspace with a 14-day trial.",
  },
  {
    q: "How can I request a demo?",
    a: "Fill out the Demo Request form right below with your restaurant name, contact details, city, and branch count, and our onboarding team will get in touch.",
  },
] as const;

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="border-t border-slate-200/80 bg-slate-50/70 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase">
            Questions &amp; Answers
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-2xs">
          {FAQS.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition hover:bg-slate-50/80"
                >
                  <span className="text-sm font-semibold text-slate-900 sm:text-base">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                      isOpen ? "rotate-180 text-blue-600" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600">
                    {item.a}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
