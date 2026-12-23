import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { FinalCtaAndFooter } from "@/components/marketing/marketing-footer";
import { MarketingNavbar } from "@/components/marketing/marketing-navbar";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — DineFlow" },
      {
        name: "description",
        content: "Privacy Policy for DineFlow restaurant management and QR ordering platform.",
      },
    ],
  }),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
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
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-slate-500">Last updated: December 2026</p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="text-base font-bold text-slate-900">1. Information We Collect</h2>
            <p className="mt-1.5">
              When you request a demo or operate a DineFlow workspace, we collect business
              contact details (such as restaurant name, owner name, email address, phone
              number, city, and branch count) along with operational data required to run
              digital menus, table QR sessions, orders, staff access, and cash receipts.
            </p>
          </section>
          <section>
            <h2 className="text-base font-bold text-slate-900">
              2. Tenant Isolation &amp; Data Security
            </h2>
            <p className="mt-1.5">
              Each restaurant tenant is isolated using server-side authorization checks and
              PostgreSQL Row-Level Security (RLS). Demo requests submitted through the
              public website are accessible only to authorized platform administrators.
            </p>
          </section>
          <section>
            <h2 className="text-base font-bold text-slate-900">3. Guest QR Sessions</h2>
            <p className="mt-1.5">
              Guests ordering via table QR codes do not need to create user accounts. Session
              and location verification checks are used strictly to validate table presence
              and prevent unauthorized orders.
            </p>
          </section>
        </div>
      </main>
      <FinalCtaAndFooter />
    </div>
  );
}
