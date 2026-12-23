import { Link } from "@tanstack/react-router";
import { ArrowRight, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";

export function FinalCtaAndFooter() {
  const year = new Date().getFullYear();

  return (
    <>
      <section className="relative overflow-hidden bg-[#101B32] py-24 text-white sm:py-32">
        <img
          src="/images/marketing/final-cta-ambience.jpg"
          alt="Evening dining room ambience"
          className="absolute inset-0 h-full w-full object-cover opacity-40"
          loading="lazy"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#101B32] via-[#101B32]/80 to-[#101B32]/70"
        />

        <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold tracking-[-0.025em] text-white sm:text-5xl">
            Bring Your Restaurant Into a Smarter Future.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
            Discover how DineFlow connects your customers, staff and kitchen in one
            seamless experience.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="h-12 w-full rounded-xl bg-[#2563EB] px-8 text-sm font-semibold text-white shadow-lg hover:bg-[#3B82F6] sm:w-auto"
            >
              <a href="#demo">
                Book Your DineFlow Demo
                <ArrowRight className="ml-2 h-4 w-4" />
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 w-full rounded-xl border-white/25 bg-white/10 px-8 text-sm font-semibold text-white backdrop-blur hover:bg-white/20 hover:text-white sm:w-auto"
            >
              <Link to="/login">Sign In to Workspace</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
            <div className="sm:col-span-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white">
                  <UtensilsCrossed className="h-4.5 w-4.5" />
                </span>
                <span className="text-lg font-bold tracking-tight text-[#101B32]">
                  DineFlow
                </span>
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#64748B]">
                Restaurant technology built to connect table QR ordering, kitchen display,
                waiter coordination, and cash payment records in one platform.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-bold tracking-[0.12em] text-[#101B32] uppercase">
                Product
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#64748B]">
                <li>
                  <a href="#features" className="hover:text-[#101B32]">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#solutions" className="hover:text-[#101B32]">
                    Solutions
                  </a>
                </li>
                <li>
                  <a href="#showcase" className="hover:text-[#101B32]">
                    Product Showcase
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-[#101B32]">
                    Pricing
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold tracking-[0.12em] text-[#101B32] uppercase">
                Company
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#64748B]">
                <li>
                  <a href="#how-it-works" className="hover:text-[#101B32]">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[#101B32]">
                    FAQ
                  </a>
                </li>
                <li>
                  <a href="#demo" className="hover:text-[#101B32]">
                    Contact &amp; Demo
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold tracking-[0.12em] text-[#101B32] uppercase">
                Access &amp; Legal
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-[#64748B]">
                <li>
                  <Link to="/login" className="hover:text-[#101B32]">
                    Owner &amp; Staff Login
                  </Link>
                </li>
                <li>
                  <Link to="/kitchen/login" className="hover:text-[#101B32]">
                    Kitchen Portal
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-[#101B32]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-[#101B32]">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-12 border-t border-slate-100 pt-6 text-center text-xs text-[#64748B] sm:flex sm:items-center sm:justify-between sm:text-left">
            <p>© {year} DineFlow. All rights reserved.</p>
            <p className="mt-2 sm:mt-0">
              Smarter Restaurant Operations. Better Dining Experiences.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
