import { Check } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/validation/price";
import type { PublicPricingPlan } from "@/modules/marketing/marketing.schema";

interface PricingSectionProps {
  plans: PublicPricingPlan[];
}

export function PricingSection({ plans }: PricingSectionProps) {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");

  return (
    <section id="pricing" className="border-t border-slate-200/80 bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase">
            Simple Pricing
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Plans Built for Every Stage of Growth
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Transparent PKR pricing with a 14-day trial and no hidden per-order commissions.
          </p>

          <div className="mt-6 inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                billingCycle === "monthly"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                billingCycle === "yearly"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Yearly Billing
            </button>
          </div>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const isRecommended = plan.code === "starter";
            const price =
              billingCycle === "yearly" ? plan.yearlyPricePkr : plan.monthlyPricePkr;

            const featureRows = [
              `Up to ${plan.maxBranches} ${plan.maxBranches === 1 ? "branch" : "branches"}`,
              `Up to ${plan.maxTables} tables with QR verification`,
              `Up to ${plan.maxMenuItems} menu items`,
              `Up to ${plan.maxStaff} staff accounts`,
              plan.features.kitchenDisplay ? "Realtime Kitchen Display System" : null,
              plan.features.cashPayments ? "Cash payments & digital receipts" : null,
              plan.features.analytics
                ? "Sales & menu analytics with CSV export"
                : "Essential order & service management",
              `${plan.trialDays}-day free trial included`,
            ].filter((row): row is string => Boolean(row));

            return (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-2xl border p-7 ${
                  isRecommended
                    ? "border-blue-600 bg-white shadow-lg ring-1 ring-blue-600/20"
                    : "border-slate-200 bg-white shadow-2xs"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                    {isRecommended ? (
                      <Badge className="bg-blue-600 text-white">Recommended</Badge>
                    ) : null}
                  </div>
                  {plan.description ? (
                    <p className="mt-2 min-h-[40px] text-sm text-slate-600">
                      {plan.description}
                    </p>
                  ) : null}

                  <div className="mt-6 flex items-baseline gap-1.5 border-b border-slate-100 pb-6">
                    <span className="text-3xl font-bold tracking-tight text-slate-900">
                      {formatCurrency(price)}
                    </span>
                    <span className="text-sm text-slate-500">
                      /{billingCycle === "yearly" ? "year" : "month"}
                    </span>
                  </div>

                  <ul className="mt-6 space-y-3">
                    {featureRows.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm text-slate-700"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <Button
                    asChild
                    className={`w-full ${
                      isRecommended
                        ? "bg-blue-600 text-white hover:bg-blue-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    <a href="#demo">Request {plan.name} Demo</a>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
