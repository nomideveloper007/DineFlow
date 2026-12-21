import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, Save, ShieldCheck, User } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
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
import { PageHeader } from "@/components/shared/page-states";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { useViewerSession, VIEWER_QUERY_KEY } from "@/lib/auth/client-auth";
import { updateProfileFn } from "@/modules/authentication/authentication.functions";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/modules/authentication/authentication.schema";

export const Route = createFileRoute("/owner/settings")({
  head: () => ({
    meta: [{ title: "Account Settings — DineFlow" }],
  }),
  component: OwnerSettingsScreen,
});

function OwnerSettingsScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const user = viewer.data?.user;
  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );

  const form = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      fullName: user?.fullName ?? "",
      phone: user?.phone ?? "",
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({
        fullName: user.fullName,
        phone: user.phone ?? "",
      });
    }
  }, [user, form]);

  const onSubmit = async (values: UpdateProfileInput) => {
    const res = await updateProfileFn({ data: values });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
    toast.success("Profile settings updated.");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Profile & Tenant"
        title="Account Settings"
        description="Manage your personal profile information and review assigned tenant permissions."
      />

      <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
        <div className="mb-5 flex items-center gap-2 border-b border-border pb-4">
          <User className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold text-foreground">Personal Profile</h2>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div>
              <label className="text-sm font-medium text-foreground">Verified Account Email</label>
              <Input
                type="email"
                value={user?.email ?? ""}
                disabled
                className="mt-1.5 bg-secondary/60"
              />
            </div>

            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input placeholder="Your full name" {...field} />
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
                  <FormLabel>Phone number</FormLabel>
                  <FormControl>
                    <Input placeholder="+92 300 1234567" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Profile
                  </>
                )}
              </Button>
            </div>
          </form>
        </Form>
      </section>

      {membership ? (
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <div className="mb-4 flex items-center justify-between border-b border-border pb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">
                Assigned Tenant Membership
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <RoleBadge role={membership.role} />
              <StatusBadge status={membership.restaurant.status} />
            </div>
          </div>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Restaurant</dt>
              <dd className="mt-0.5 font-semibold text-foreground">{membership.restaurant.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Slug</dt>
              <dd className="mt-0.5 font-mono text-xs text-foreground">
                /{membership.restaurant.slug}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-muted-foreground uppercase">
                Security Notice
              </dt>
              <dd className="mt-0.5 text-xs text-muted-foreground">
                Tenant roles and restaurant operating status are managed by DineFlow Platform
                Administrators and enforced via PostgreSQL Row-Level Security.
              </dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}
