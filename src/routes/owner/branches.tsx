import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Building2, Edit3, Loader2, MapPin, Plus, Power, PowerOff } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { COMMON_TIMEZONES } from "@/config/timezones";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { useViewerSession } from "@/lib/auth/client-auth";
import {
  createBranchFn,
  deactivateBranchFn,
  getBranchesFn,
  updateBranchFn,
} from "@/modules/branches/branch.functions";
import { branchFieldsSchema, branchStatusSchema } from "@/modules/branches/branch.schema";
import type { BranchRecord } from "@/modules/branches/branch.types";

const branchFormSchema = branchFieldsSchema.extend({
  status: branchStatusSchema,
});

type BranchFormValues = z.infer<typeof branchFormSchema>;

export const Route = createFileRoute("/owner/branches")({
  head: () => ({
    meta: [{ title: "Branch Management — DineFlow" }],
  }),
  component: BranchManagementScreen,
});

function BranchManagementScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const form = useForm<BranchFormValues>({
    resolver: zodResolver(branchFormSchema),
    defaultValues: {
      name: "",
      address: "",
      latitude: 24.8607,
      longitude: 67.0011,
      timezone: "Asia/Karachi",
      geofenceRadiusM: 150,
      status: "active",
    },
  });

  const openCreateModal = () => {
    setEditingBranch(null);
    setFormError(null);
    form.reset({
      name: "",
      address: "",
      latitude: 24.8607,
      longitude: 67.0011,
      timezone: "Asia/Karachi",
      geofenceRadiusM: 150,
      status: "active",
    });
    setDialogOpen(true);
  };

  const openEditModal = (branch: BranchRecord) => {
    setEditingBranch(branch);
    setFormError(null);
    form.reset({
      name: branch.name,
      address: branch.address ?? "",
      latitude: branch.latitude,
      longitude: branch.longitude,
      timezone: branch.timezone,
      geofenceRadiusM: branch.geofenceRadiusM,
      status: branch.status,
    });
    setDialogOpen(true);
  };

  const onSubmit = async (values: BranchFormValues) => {
    setFormError(null);
    if (!restaurantId) return;

    if (editingBranch) {
      const res = await updateBranchFn({
        data: {
          branchId: editingBranch.id,
          ...values,
        },
      });
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      toast.success(`Branch "${values.name}" updated.`);
    } else {
      const res = await createBranchFn({
        data: {
          restaurantId,
          name: values.name,
          address: values.address,
          latitude: values.latitude,
          longitude: values.longitude,
          timezone: values.timezone,
          geofenceRadiusM: values.geofenceRadiusM,
        },
      });
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      toast.success(`Branch "${values.name}" created.`);
    }

    setDialogOpen(false);
    await Promise.all([
      branchesQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "workspace"] }),
    ]);
  };

  const handleToggleStatus = async (branch: BranchRecord) => {
    setTogglingId(branch.id);
    try {
      if (branch.status === "active") {
        const res = await deactivateBranchFn({ data: { branchId: branch.id } });
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success(`Branch "${branch.name}" deactivated.`);
      } else {
        const res = await updateBranchFn({
          data: {
            branchId: branch.id,
            name: branch.name,
            address: branch.address ?? "",
            latitude: branch.latitude,
            longitude: branch.longitude,
            timezone: branch.timezone,
            geofenceRadiusM: branch.geofenceRadiusM,
            status: "active",
          },
        });
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success(`Branch "${branch.name}" reactivated.`);
      }

      await Promise.all([
        branchesQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "workspace"] }),
      ]);
    } finally {
      setTogglingId(null);
    }
  };

  if (branchesQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!branchesQuery.data?.ok) {
    return (
      <ErrorAlert
        title="Unable to load branches"
        message={branchesQuery.data?.error.message ?? "Could not fetch branch list."}
        onRetry={() => void branchesQuery.refetch()}
      />
    );
  }

  const branches = branchesQuery.data.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Locations & Geofencing"
        title="Branch Management"
        description="Configure branch addresses, IANA timezones, GPS coordinates, and geofence radii."
        actions={
          <Button type="button" disabled={!isRestaurantActive} onClick={openCreateModal}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Branch
          </Button>
        }
      />

      {branches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No branches yet"
          description="Create your first branch location to configure its address, timezone, coordinates, and geofence."
          action={
            <Button type="button" disabled={!isRestaurantActive} onClick={openCreateModal}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Branch
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/70 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3.5">Branch &amp; Address</th>
                  <th className="px-5 py-3.5">Timezone</th>
                  <th className="px-5 py-3.5">Coordinates</th>
                  <th className="px-5 py-3.5">Geofence</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {branches.map((branch) => (
                  <tr key={branch.id} className="transition-colors hover:bg-secondary/40">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-foreground">{branch.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {branch.address || "No street address"}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs font-medium text-foreground">
                      {branch.timezone}
                    </td>
                    <td className="px-5 py-4 font-mono text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-primary" />
                        {branch.latitude.toFixed(4)}, {branch.longitude.toFixed(4)}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-xs text-foreground">
                      {branch.geofenceRadiusM} m
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={branch.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={!isRestaurantActive}
                          onClick={() => openEditModal(branch)}
                        >
                          <Edit3 className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!isRestaurantActive || togglingId === branch.id}
                          onClick={() => void handleToggleStatus(branch)}
                          className={
                            branch.status === "active"
                              ? "text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              : "text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                          }
                        >
                          {branch.status === "active" ? (
                            <>
                              <PowerOff className="mr-1 h-3.5 w-3.5" />
                              Deactivate
                            </>
                          ) : (
                            <>
                              <Power className="mr-1 h-3.5 w-3.5" />
                              Activate
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingBranch ? "Edit Branch" : "Create New Branch"}</DialogTitle>
            <DialogDescription>
              Configure validated GPS coordinates, IANA timezone, and geofence radius.
            </DialogDescription>
          </DialogHeader>

          {formError ? <ErrorAlert title="Branch validation failed" message={formError} /> : null}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Branch name *</FormLabel>
                    <FormControl>
                      <Input placeholder="DHA Phase 6 Branch" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Street address</FormLabel>
                    <FormControl>
                      <Input placeholder="Khayaban-e-Sehar, Phase 6" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="latitude"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Latitude (-90..90) *</FormLabel>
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
                      <FormLabel>Longitude (-180..180) *</FormLabel>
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
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="timezone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Timezone *</FormLabel>
                      <FormControl>
                        <select
                          value={field.value}
                          onChange={field.onChange}
                          className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1 text-sm shadow-2xs"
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
                  name="geofenceRadiusM"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Geofence (1–5000 m) *</FormLabel>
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

              {editingBranch ? (
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Branch status</FormLabel>
                      <FormControl>
                        <select
                          value={field.value}
                          onChange={field.onChange}
                          className="flex h-9 w-full rounded-md border border-input bg-card px-3 py-1 text-sm shadow-2xs"
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Inactive</option>
                        </select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : editingBranch ? (
                    "Save Changes"
                  ) : (
                    "Create Branch"
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
