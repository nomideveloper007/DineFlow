import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Building2, Loader2, Mail, Store } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { COMMON_TIMEZONES } from "@/config/timezones";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ErrorAlert, InvitationDeliveryBanner, PageHeader } from "@/components/shared/page-states";
import { createRestaurantFn } from "@/modules/restaurants/restaurant.functions";
import {
  createRestaurantSchema,
  slugifyRestaurantName,
  type CreateRestaurantInput,
} from "@/modules/restaurants/restaurant.schema";
import type { CreateRestaurantResult } from "@/modules/restaurants/restaurant.types";

export const Route = createFileRoute("/super-admin/restaurants/new")({
  head: () => ({
    meta: [{ title: "Create Restaurant — DineFlow" }],
  }),
  component: CreateRestaurantScreen,
});

function CreateRestaurantScreen() {
  const queryClient = useQueryClient();
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    result: CreateRestaurantResult;
    ownerEmail: string;
    restaurantName: string;
  } | null>(null);

  const form = useForm<CreateRestaurantInput>({
    resolver: zodResolver(createRestaurantSchema),
    defaultValues: {
      name: "",
      slug: "",
      email: "",
      phone: "",
      address: "",
      branchName: "Main Branch",
      branchAddress: "",
      latitude: 24.8607,
      longitude: 67.0011,
      timezone: "Asia/Karachi",
      geofenceRadiusM: 150,
      ownerEmail: "",
    },
  });

  const onSubmit = async (values: CreateRestaurantInput) => {
    setSubmitError(null);
    const response = await createRestaurantFn({ data: values });

    if (!response.ok) {
      setSubmitError(response.error.message);
      if (response.error.fieldErrors) {
        for (const [key, messages] of Object.entries(response.error.fieldErrors)) {
          const msg = messages[0];
          if (msg && key in values) {
            form.setError(key as keyof CreateRestaurantInput, { message: msg });
          }
        }
      }
      return;
    }

    await queryClient.invalidateQueries({ queryKey: ["dineflow", "super-admin"] });
    toast.success(`Restaurant "${values.name}" provisioned atomically.`);
    setCreatedResult({
      result: response.data,
      ownerEmail: values.ownerEmail,
      restaurantName: values.name,
    });
  };

  if (createdResult) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          eyebrow="Onboarding Complete"
          title={`${createdResult.restaurantName} is Ready`}
          description="Restaurant record, initial branch, hashed owner invitation, and audit event were committed in one PostgreSQL transaction."
        />

        <InvitationDeliveryBanner
          delivered={createdResult.result.emailDelivery.delivered}
          mode={createdResult.result.emailDelivery.mode}
          inviteUrl={createdResult.result.emailDelivery.inviteUrl}
          recipientEmail={createdResult.ownerEmail}
        />

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-5">
          <Button asChild>
            <Link
              to="/super-admin/restaurants/$restaurantId"
              params={{ restaurantId: createdResult.result.restaurantId }}
            >
              Open Restaurant Details
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              form.reset();
              setSlugEditedManually(false);
              setCreatedResult(null);
            }}
          >
            Onboard Another Restaurant
          </Button>
          <Button asChild variant="ghost">
            <Link to="/super-admin/restaurants">Back to Restaurant List</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Transactional Tenant Onboarding"
        title="Create Restaurant"
        description="Provision a new restaurant tenant, its primary branch, and a single-use cryptographic owner invitation."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/super-admin/restaurants">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back to list
            </Link>
          </Button>
        }
      />

      {submitError ? (
        <ErrorAlert title="Could not create restaurant" message={submitError} />
      ) : null}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" noValidate>
          {/* Section 1: Restaurant Identity */}
          <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
            <div className="mb-5 flex items-center gap-2.5 border-b border-border pb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary">
                <Store className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">Restaurant Profile</h2>
                <p className="text-xs text-muted-foreground">
                  Core tenant identity and public URL slug
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Restaurant name *</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Spice Garden Fine Dining"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          if (!slugEditedManually) {
                            form.setValue("slug", slugifyRestaurantName(e.target.value), {
                              shouldValidate: form.formState.isSubmitted,
                            });
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="slug"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unique slug *</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="spice-garden"
                        {...field}
                        onChange={(e) => {
                          setSlugEditedManually(true);
                          field.onChange(e.target.value.toLowerCase());
                        }}
                      />
                    </FormControl>
                    <FormDescription>Lowercase letters, numbers, and hyphens only.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contact email *</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="contact@spicegarden.com" {...field} />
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
                    <FormLabel>Phone</FormLabel>
                    <FormControl>
                      <Input placeholder="+92 21 35870000" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Headquarters address</FormLabel>
                    <FormControl>
                      <Input placeholder="Plot 14-C, Bukhari Commercial, Clifton" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </section>

          {/* Section 2: Initial Branch */}
          <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
            <div className="mb-5 flex items-center gap-2.5 border-b border-border pb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">Initial Branch</h2>
                <p className="text-xs text-muted-foreground">
                  Coordinates, timezone, and geofence radius for the first location
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="branchName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Initial branch name *</FormLabel>
                    <FormControl>
                      <Input placeholder="Clifton Flagship" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="timezone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Timezone (IANA) *</FormLabel>
                    <FormControl>
                      <select
                        value={field.value}
                        onChange={field.onChange}
                        className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1 text-sm shadow-2xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {COMMON_TIMEZONES.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="branchAddress"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Branch street address</FormLabel>
                    <FormControl>
                      <Input placeholder="Street 6, Block 4, Clifton" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="latitude"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Latitude (-90 to 90) *</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="any"
                        value={Number.isNaN(field.value) ? "" : field.value}
                        onChange={(e) =>
                          field.onChange(
                            e.target.value === "" ? Number.NaN : Number(e.target.value),
                          )
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="longitude"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Longitude (-180 to 180) *</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="any"
                        value={Number.isNaN(field.value) ? "" : field.value}
                        onChange={(e) =>
                          field.onChange(
                            e.target.value === "" ? Number.NaN : Number(e.target.value),
                          )
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="geofenceRadiusM"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Geofence radius (meters, 1–5000) *</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={5000}
                        step={1}
                        value={Number.isNaN(field.value) ? "" : field.value}
                        onChange={(e) =>
                          field.onChange(
                            e.target.value === "" ? Number.NaN : Number(e.target.value),
                          )
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </section>

          {/* Section 3: Owner Assignment */}
          <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
            <div className="mb-5 flex items-center gap-2.5 border-b border-border pb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary">
                <Mail className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">Owner Invitation</h2>
                <p className="text-xs text-muted-foreground">
                  Issues a single-use, 72-hour expiring, SHA-256 hashed owner invitation token
                </p>
              </div>
            </div>

            <FormField
              control={form.control}
              name="ownerEmail"
              render={({ field }) => (
                <FormItem className="max-w-md">
                  <FormLabel>Assigned owner email *</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="owner@spicegarden.com" {...field} />
                  </FormControl>
                  <FormDescription>
                    Only an authenticated user verified with this exact email address can accept the
                    owner invitation.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </section>

          <div className="flex items-center justify-end gap-3">
            <Button asChild type="button" variant="outline">
              <Link to="/super-admin/restaurants">Cancel</Link>
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Provisioning Tenant...
                </>
              ) : (
                "Create Restaurant & Send Owner Invite"
              )}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
