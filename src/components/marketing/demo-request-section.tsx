import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { ErrorAlert } from "@/components/shared/page-states";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitDemoRequestFn } from "@/modules/marketing/marketing.functions";
import {
  demoRequestSchema,
  type DemoRequestInput,
  type DemoRequestReceipt,
} from "@/modules/marketing/marketing.schema";

export function DemoRequestSection() {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DemoRequestReceipt | null>(null);

  const form = useForm<DemoRequestInput>({
    resolver: zodResolver(demoRequestSchema),
    defaultValues: {
      restaurantName: "",
      ownerName: "",
      email: "",
      phone: "",
      city: "",
      branchCount: 1,
      message: "",
      website: "",
    },
  });

  const onSubmit = async (values: DemoRequestInput) => {
    setSubmitError(null);
    const res = await submitDemoRequestFn({ data: values });
    if (!res.ok) {
      setSubmitError(res.error.message);
      return;
    }
    setReceipt(res.data);
    form.reset();
  };

  return (
    <section
      id="demo"
      className="border-t border-slate-200/80 bg-[#FAF9F6] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
          {/* LEFT: Editorial Story + Photography */}
          <div className="space-y-6 lg:col-span-5">
            <div>
              <p className="text-xs font-bold tracking-[0.14em] text-[#2563EB] uppercase">
                Live Product Walkthrough
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-[-0.025em] text-[#101B32] sm:text-4xl">
                Experience DineFlow With Your Own Menu &amp; Tables
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#64748B]">
                Book a personalized walkthrough of QR ordering, Kitchen Display, Waiter
                table routing, and cash payment receipts.
              </p>
            </div>

            <div className="space-y-3 text-sm text-[#101B32]">
              {[
                "Live walkthrough of Owner, Customer, Kitchen & Waiter portals",
                "14-day trial workspace setup for single or multi-branch outlets",
                "No fabricated claims — see the real platform in action",
              ].map((item) => (
                <div key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-3xl border border-slate-200 shadow-sm">
              <img
                src="/images/marketing/qr-table-scan.jpg"
                alt="Guest ordering via QR stand at a modern cafe"
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
              />
            </div>
          </div>

          {/* RIGHT: Clean Lead Form */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:col-span-7">
            {receipt ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-[#101B32]">
                  Demo Request Received
                </h3>
                <p className="mt-2 text-sm text-[#64748B]">
                  Thank you! Your demo request for{" "}
                  <span className="font-semibold text-[#101B32]">
                    {receipt.restaurantName}
                  </span>{" "}
                  has been recorded. Our team will reach out shortly.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-5"
                  onClick={() => setReceipt(null)}
                >
                  Submit Another Request
                </Button>
              </div>
            ) : (
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  {submitError ? <ErrorAlert message={submitError} /> : null}

                  <div className="hidden" aria-hidden="true">
                    <Input tabIndex={-1} autoComplete="off" {...form.register("website")} />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="restaurantName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Restaurant Name *</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Cafe Dozy" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="ownerName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Owner / Manager Name *</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Noman Ahmad" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email Address *</FormLabel>
                          <FormControl>
                            <Input type="email" placeholder="owner@restaurant.com" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone / WhatsApp *</FormLabel>
                          <FormControl>
                            <Input type="tel" placeholder="+92 300 1234567" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>City *</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Lahore, Karachi, Islamabad" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="branchCount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Number of Branches *</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={1}
                              max={500}
                              value={
                                typeof field.value === "number" ||
                                typeof field.value === "string"
                                  ? field.value
                                  : 1
                              }
                              onChange={(e) => field.onChange(e.target.value)}
                              onBlur={field.onBlur}
                              name={field.name}
                              ref={field.ref}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="message"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Message (Optional)</FormLabel>
                        <FormControl>
                          <Textarea
                            rows={3}
                            placeholder="Share your seating capacity, current workflow, or preferred demo time..."
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button
                    type="submit"
                    size="lg"
                    className="h-12 w-full rounded-xl bg-[#2563EB] text-white hover:bg-[#1d4ed8]"
                    disabled={form.formState.isSubmitting}
                  >
                    {form.formState.isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Submitting Request...
                      </>
                    ) : (
                      <>
                        <Send className="mr-2 h-4 w-4" />
                        Book Your DineFlow Demo
                      </>
                    )}
                  </Button>
                </form>
              </Form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
