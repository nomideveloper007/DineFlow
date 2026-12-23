import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { DemoRequestSection } from "@/components/marketing/demo-request-section";
import { FaqSection } from "@/components/marketing/faq-section";
import { FeaturesSection } from "@/components/marketing/features-section";
import { HeroShowcase } from "@/components/marketing/hero-showcase";
import { HowItWorksSection } from "@/components/marketing/how-it-works-section";
import { FinalCtaAndFooter } from "@/components/marketing/marketing-footer";
import { MarketingNavbar } from "@/components/marketing/marketing-navbar";
import { PricingSection } from "@/components/marketing/pricing-section";
import { ProblemSolutionSection } from "@/components/marketing/problem-solution-section";
import { ProductShowcaseTabs } from "@/components/marketing/product-showcase-tabs";
import { BenefitsSection } from "@/components/marketing/benefits-section";
import { Button } from "@/components/ui/button";
import { useViewerSession } from "@/lib/auth/client-auth";
import { claimSuperAdminBootstrapFn } from "@/modules/authentication/authentication.functions";
import { getPublicPricingPlansFn } from "@/modules/marketing/marketing.functions";
import type { PublicPricingPlan } from "@/modules/marketing/marketing.schema";

const FALLBACK_PLANS: PublicPricingPlan[] = [
  {
    id: "launch",
    code: "launch",
    name: "Launch",
    description: "Essential QR ordering and kitchen workflow for single-branch restaurants.",
    monthlyPricePkr: 4999,
    yearlyPricePkr: 49990,
    maxBranches: 1,
    maxTables: 15,
    maxMenuItems: 60,
    maxStaff: 8,
    trialDays: 14,
    features: { kitchenDisplay: true, cashPayments: true, analytics: false },
  },
  {
    id: "starter",
    code: "starter",
    name: "Starter",
    description: "Multi-branch dining, digital receipts, and sales analytics for growing brands.",
    monthlyPricePkr: 9999,
    yearlyPricePkr: 99990,
    maxBranches: 3,
    maxTables: 45,
    maxMenuItems: 200,
    maxStaff: 25,
    trialDays: 14,
    features: { kitchenDisplay: true, cashPayments: true, analytics: true },
  },
  {
    id: "growth",
    code: "growth",
    name: "Growth",
    description: "High-capacity multi-branch platform with full analytics and priority scale.",
    monthlyPricePkr: 14999,
    yearlyPricePkr: 149990,
    maxBranches: 15,
    maxTables: 250,
    maxMenuItems: 1000,
    maxStaff: 100,
    trialDays: 14,
    features: { kitchenDisplay: true, cashPayments: true, analytics: true },
  },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DineFlow — Smart Restaurant Management & QR Ordering Software" },
      {
        name: "description",
        content:
          "Manage restaurant QR ordering, digital menus, kitchen operations, staff, tables and payments with DineFlow.",
      },
      {
        property: "og:title",
        content: "DineFlow — Smart Restaurant Management & QR Ordering Software",
      },
      {
        property: "og:description",
        content:
          "Manage restaurant QR ordering, digital menus, kitchen operations, staff, tables and payments with DineFlow.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "DineFlow — Smart Restaurant Management & QR Ordering Software",
      },
      {
        name: "twitter:description",
        content:
          "From QR-based ordering to kitchen operations, staff management and payments — DineFlow connects your entire restaurant in one simple platform.",
      },
    ],
  }),
  component: DineFlowMarketingHome,
});

function DineFlowMarketingHome() {
  const viewer = useViewerSession();
  const navigate = useNavigate();
  const [claiming, setClaiming] = useState(false);

  const plansQuery = useQuery({
    queryKey: ["public-pricing-plans"],
    queryFn: () => getPublicPricingPlansFn(),
    staleTime: 0,
  });

  const handleClaimBootstrap = async () => {
    setClaiming(true);
    try {
      const res = await claimSuperAdminBootstrapFn();
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Platform Super Admin access activated.");
      await viewer.refetch();
      await navigate({ to: "/super-admin/dashboard" });
    } finally {
      setClaiming(false);
    }
  };

  const session = viewer.data;
  const plans = plansQuery.data && plansQuery.data.length > 0 ? plansQuery.data : FALLBACK_PLANS;

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-slate-900">
      <MarketingNavbar />

      {session?.authenticated && session.canBootstrapSuperAdmin ? (
        <div className="border-b border-blue-200 bg-blue-50/90 px-4 py-3">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <p className="text-xs font-medium text-blue-950">
              First-time setup detected for <strong>{session.user?.email}</strong>. Activate
              your initial Platform Super Admin role.
            </p>
            <Button
              type="button"
              size="sm"
              disabled={claiming}
              onClick={() => void handleClaimBootstrap()}
            >
              {claiming ? "Activating..." : "Activate Super Admin"}
            </Button>
          </div>
        </div>
      ) : null}

      <main>
        <HeroShowcase />
        <ProblemSolutionSection />
        <FeaturesSection />
        <HowItWorksSection />
        <ProductShowcaseTabs />
        <BenefitsSection />
        <PricingSection plans={plans} />
        <FaqSection />
        <DemoRequestSection />
      </main>

      <FinalCtaAndFooter />
    </div>
  );
}
