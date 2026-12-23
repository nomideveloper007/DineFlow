import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { FinalCtaAndFooter } from "@/components/marketing/marketing-footer";
import { MarketingNavbar } from "@/components/marketing/marketing-navbar";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — DineFlow" },
      {
        name: "description",
        content: "Terms of Service for DineFlow restaurant management and QR ordering SaaS.",
      },
    ],
  }),
  component: TermsOfServicePage,
});

function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <MarketingNavbar />
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to DineFlow
        </Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
          Terms of Service
        </h1>
        <p className="mt-2 text-sm text-slate-500">Last updated: December 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="text-base font-bold text-slate-900">1. Platform Access</h2>
            <p className="mt-1.5">
              DineFlow provides multi-tenant restaurant management software including QR code
              ordering, digital menu management, kitchen display, staff coordination, cash
              payment records, and reporting under your assigned subscription plan.
            </p>
          </section>
          <section>
            <h2 className="text-base font-bold text-slate-900">
              2. Restaurant Responsibilities
            </h2>
            <p className="mt-1.5">
              Restaurant operators are responsible for the accuracy of their menu items, PKR
              prices, descriptive dietary labels, tax/service charge configuration, staff role
              assignments, and cash collection reconciliation.
            </p>
          </section>
          <section>
            <h2 className="text-base font-bold text-slate-900">
              3. Subscriptions &amp; Data Retention
            </h2>
            <p className="mt-1.5">
              Plans are billed monthly or yearly in PKR as configured on the platform. If a
              subscription expires or is suspended, historical orders, receipts, and reports
              remain preserved.
            </p>
          </section>
        </div>
      </main>
      <FinalCtaAndFooter />
    </div>
  );
}
