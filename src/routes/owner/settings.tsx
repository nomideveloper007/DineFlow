import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  ExternalLink,
  ImagePlus,
  Loader2,
  LocateFixed,
  MapPin,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  User,
} from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-states";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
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
import { COMMON_TIMEZONES } from "@/config/timezones";
import { useViewerSession, VIEWER_QUERY_KEY } from "@/lib/auth/client-auth";
import { updateProfileFn } from "@/modules/authentication/authentication.functions";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/modules/authentication/authentication.schema";
import { getBranchesFn, updateBranchFn } from "@/modules/branches/branch.functions";
import {
  getOwnerRestaurantSettingsFn,
  updateOwnerRestaurantSettingsFn,
} from "@/modules/restaurants/restaurant.functions";

export const Route = createFileRoute("/owner/settings")({
  head: () => ({
    meta: [{ title: "Account & Restaurant Settings — DineFlow" }],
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
  const restaurantId = membership?.restaurantId ?? "";
  const canEditRestaurant =
    membership?.role === "owner" || membership?.role === "manager";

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

  const restaurantSettingsQuery = useQuery({
    queryKey: ["dineflow", "owner", "restaurant-settings", restaurantId],
    queryFn: () => getOwnerRestaurantSettingsFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId) && canEditRestaurant,
  });

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId) && canEditRestaurant,
  });

  // Restaurant Settings State
  const [restName, setRestName] = useState("");
  const [restPhone, setRestPhone] = useState("");
  const [restAddress, setRestAddress] = useState("");
  const [restLogoUrl, setRestLogoUrl] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [orderingEnabled, setOrderingEnabled] = useState(true);
  const [taxRate, setTaxRate] = useState("0");
  const [serviceCharge, setServiceCharge] = useState("0");
  const [savingRest, setSavingRest] = useState(false);

  useEffect(() => {
    const r = restaurantSettingsQuery.data?.ok ? restaurantSettingsQuery.data.data : null;
    if (!r) return;
    setRestName(r.name);
    setRestPhone(r.phone ?? "");
    setRestAddress(r.address ?? "");
    setRestLogoUrl(r.logoUrl ?? "");
    setOrderingEnabled(r.orderingEnabled);
    setTaxRate(String(r.taxRatePercent));
    setServiceCharge(String(r.serviceChargePercent));
  }, [restaurantSettingsQuery.data]);

  // Branch Location State
  const branches = branchesQuery.data?.ok ? branchesQuery.data.data : [];
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ?? branches[0] ?? null;

  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [branchLat, setBranchLat] = useState("");
  const [branchLng, setBranchLng] = useState("");
  const [branchRadius, setBranchRadius] = useState("100");
  const [branchTimezone, setBranchTimezone] = useState("Asia/Karachi");
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsStatusMessage, setGpsStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [savingBranch, setSavingBranch] = useState(false);

  useEffect(() => {
    if (!activeBranch) return;
    setSelectedBranchId(activeBranch.id);
    setBranchName(activeBranch.name);
    setBranchAddress(activeBranch.address ?? "");
    setBranchLat(String(activeBranch.latitude));
    setBranchLng(String(activeBranch.longitude));
    setBranchRadius(String(activeBranch.geofenceRadiusM));
    setBranchTimezone(activeBranch.timezone);
  }, [activeBranch]);

  const onSubmitProfile = async (values: UpdateProfileInput) => {
    const res = await updateProfileFn({ data: values });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
    toast.success("Profile settings updated.");
  };

  const handleLogoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !restaurantId) return;
    setUploadingLogo(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      const formData = new FormData();
      formData.append("restaurantId", restaurantId);
      formData.append("scope", "logos");
      if (restLogoUrl) formData.append("replaceImageUrl", restLogoUrl);
      formData.append("file", file);

      const res = await fetch("/api/menu/images", {
        method: "POST",
        credentials: "same-origin",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const payload = (await res.json()) as
        | { ok: true; data: { publicUrl: string } }
        | { ok: false; error: { message: string } };

      if (!payload.ok) {
        toast.error(payload.error.message);
        return;
      }

      setRestLogoUrl(payload.data.publicUrl);
      await updateOwnerRestaurantSettingsFn({
        data: {
          restaurantId,
          name: restName || membership?.restaurant.name || "Restaurant",
          phone: restPhone || null,
          address: restAddress || null,
          orderingEnabled,
          taxRatePercent: Number(taxRate) || 0,
          serviceChargePercent: Number(serviceCharge) || 0,
          logoUrl: payload.data.publicUrl,
        },
      });
      await queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "restaurant-settings", restaurantId],
      });
      toast.success("Restaurant logo uploaded and saved.");
    } catch {
      toast.error("Failed to upload restaurant logo.");
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  };

  const handleRemoveLogo = async () => {
    if (!restLogoUrl || !restaurantId) return;
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      await fetch("/api/menu/images", {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ restaurantId, imageUrlOrPath: restLogoUrl }),
      });
    } catch {
      // Clear reference even if remote file was already deleted
    }
    setRestLogoUrl("");
    await updateOwnerRestaurantSettingsFn({
      data: {
        restaurantId,
        name: restName || membership?.restaurant.name || "Restaurant",
        phone: restPhone || null,
        address: restAddress || null,
        orderingEnabled,
        taxRatePercent: Number(taxRate) || 0,
        serviceChargePercent: Number(serviceCharge) || 0,
        logoUrl: null,
      },
    });
    toast.success("Restaurant logo removed.");
  };

  const handleSaveRestaurant = async () => {
    if (!restaurantId || savingRest) return;
    setSavingRest(true);
    try {
      const res = await updateOwnerRestaurantSettingsFn({
        data: {
          restaurantId,
          name: restName,
          phone: restPhone || null,
          address: restAddress || null,
          orderingEnabled,
          taxRatePercent: Number(taxRate) || 0,
          serviceChargePercent: Number(serviceCharge) || 0,
          logoUrl: restLogoUrl || null,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
      await queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "restaurant-settings", restaurantId],
      });
      toast.success("Restaurant settings saved.");
    } finally {
      setSavingRest(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      const msg = "Your browser does not support GPS location.";
      setGpsStatusMessage({ type: "error", text: msg });
      toast.error(msg);
      return;
    }
    setLocatingGps(true);
    setGpsStatusMessage(null);

    const onSuccess = (pos: GeolocationPosition) => {
      setBranchLat(pos.coords.latitude.toFixed(6));
      setBranchLng(pos.coords.longitude.toFixed(6));
      setLocatingGps(false);
      const msg = `Location captured (${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}, ±${Math.round(pos.coords.accuracy)}m). Click Save Branch Location to apply.`;
      setGpsStatusMessage({ type: "success", text: msg });
      toast.success("Current location captured.");
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocatingGps(false);
          const msg =
            "Location permission was denied. Allow Location for localhost:5173 in your browser and ensure Windows Location Services are enabled.";
          setGpsStatusMessage({ type: "error", text: msg });
          toast.error(msg);
          return;
        }
        // Fallback to standard-accuracy network/Wi-Fi location if high-accuracy GPS times out or is unavailable on desktop
        navigator.geolocation.getCurrentPosition(
          onSuccess,
          (fallbackErr) => {
            setLocatingGps(false);
            const msg =
              fallbackErr.message ||
              "Unable to fetch current location. You can also enter Latitude and Longitude manually.";
            setGpsStatusMessage({ type: "error", text: msg });
            toast.error(msg);
          },
          { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  };

  const handleSaveBranchLocation = async () => {
    if (!activeBranch || savingBranch) return;
    setSavingBranch(true);
    try {
      const res = await updateBranchFn({
        data: {
          branchId: activeBranch.id,
          name: branchName,
          address: branchAddress,
          latitude: Number(branchLat),
          longitude: Number(branchLng),
          geofenceRadiusM: Number(branchRadius) || 100,
          timezone: branchTimezone,
          status: activeBranch.status,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "branches", restaurantId],
      });
      toast.success("Branch location & geofence updated.");
    } finally {
      setSavingBranch(false);
    }
  };

  const parsedLat = Number(branchLat);
  const parsedLng = Number(branchLng);
  const hasValidCoords =
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    branchLat.trim() !== "" &&
    branchLng.trim() !== "";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Profile & Tenant"
        title="Account & Restaurant Settings"
        description="Manage your profile, restaurant ordering configuration, and branch GPS location."
      />

      {/* 1. Personal Profile */}
      <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
        <div className="mb-5 flex items-center gap-2 border-b border-border pb-4">
          <User className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold text-foreground">Personal Profile</h2>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmitProfile)} className="space-y-4" noValidate>
            <div>
              <label className="text-sm font-medium text-foreground">Verified Account Email</label>
              <Input
                type="email"
                value={user?.email ?? ""}
                disabled
                className="mt-1.5 bg-secondary/60"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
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
            </div>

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

      {/* 2. Restaurant Details & Ordering Config */}
      {canEditRestaurant && restaurantSettingsQuery.data?.ok ? (
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <div className="mb-5 flex items-center gap-2 border-b border-border pb-4">
            <Store className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Restaurant Details &amp; Ordering
            </h2>
          </div>

          <div className="space-y-4">
            {/* Restaurant Logo Upload */}
            <div className="rounded-xl border border-border bg-secondary/20 p-4">
              <p className="text-xs font-semibold text-foreground">
                Restaurant Logo (Shown to customers on QR scan &amp; menu)
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                {restLogoUrl ? (
                  <img
                    src={restLogoUrl}
                    alt={restName || "Restaurant Logo"}
                    className="h-16 w-16 rounded-xl border border-border bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-border bg-white text-muted-foreground">
                    <Store className="h-6 w-6 opacity-50" />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-2 text-xs font-semibold shadow-2xs hover:bg-secondary">
                    {uploadingLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-primary" />
                    )}
                    {restLogoUrl ? "Replace Logo" : "Upload Logo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingLogo}
                      onChange={(e) => void handleLogoFileChange(e)}
                    />
                  </label>
                  {restLogoUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      onClick={() => void handleRemoveLogo()}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Restaurant Name *</label>
                <Input value={restName} onChange={(e) => setRestName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Contact Phone</label>
                <Input
                  value={restPhone}
                  onChange={(e) => setRestPhone(e.target.value)}
                  placeholder="+92 21 35870000"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Restaurant Address</label>
              <Input
                value={restAddress}
                onChange={(e) => setRestAddress(e.target.value)}
                placeholder="Street, Area, City"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Tax Rate (%)</label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Service Charge (%)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={serviceCharge}
                  onChange={(e) => setServiceCharge(e.target.value)}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-3.5 py-2.5 text-sm">
              <div>
                <p className="font-semibold text-foreground">Enable Customer QR Ordering</p>
                <p className="text-xs text-muted-foreground">
                  Allow guests with verified table sessions to place orders.
                </p>
              </div>
              <input
                type="checkbox"
                checked={orderingEnabled}
                onChange={(e) => setOrderingEnabled(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>

            <div className="flex justify-end">
              <Button type="button" disabled={savingRest} onClick={() => void handleSaveRestaurant()}>
                {savingRest ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Restaurant Settings
                  </>
                )}
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      {/* 3. Branch Location & GPS Geofence */}
      {canEditRestaurant && branches.length > 0 && activeBranch ? (
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              <h2 className="text-base font-semibold text-foreground">
                Branch Location &amp; GPS Geofence
              </h2>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={locatingGps}
              onClick={handleUseCurrentLocation}
            >
              {locatingGps ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Getting Location...
                </>
              ) : (
                <>
                  <LocateFixed className="mr-1.5 h-3.5 w-3.5 text-primary" />
                  Get My Current Location
                </>
              )}
            </Button>
          </div>

          <div className="space-y-4">
            {branches.length > 1 ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Select Branch</label>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  <select
                    value={activeBranch.id}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Branch Name *</label>
                <Input value={branchName} onChange={(e) => setBranchName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Branch Address</label>
                <Input
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Block, Street, City"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Latitude *</label>
                <Input
                  type="number"
                  step="any"
                  value={branchLat}
                  onChange={(e) => setBranchLat(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Longitude *</label>
                <Input
                  type="number"
                  step="any"
                  value={branchLng}
                  onChange={(e) => setBranchLng(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Geofence Radius (meters)
                </label>
                <Input
                  type="number"
                  min="1"
                  max="5000"
                  value={branchRadius}
                  onChange={(e) => setBranchRadius(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Timezone</label>
                <select
                  value={branchTimezone}
                  onChange={(e) => setBranchTimezone(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {gpsStatusMessage ? (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  gpsStatusMessage.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {gpsStatusMessage.text}
              </div>
            ) : null}

            {hasValidCoords ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/50 px-3.5 py-2.5 text-xs">
                <span className="text-muted-foreground">
                  Saved GPS:{" "}
                  <strong className="text-foreground">
                    {parsedLat.toFixed(6)}, {parsedLng.toFixed(6)}
                  </strong>{" "}
                  ({branchRadius}m radius)
                </span>
                <a
                  href={`https://www.google.com/maps?q=${parsedLat},${parsedLng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  View on Google Maps
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ) : null}

            <div className="flex justify-end">
              <Button
                type="button"
                disabled={savingBranch}
                onClick={() => void handleSaveBranchLocation()}
              >
                {savingBranch ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving Location...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Branch Location
                  </>
                )}
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      {/* 4. Assigned Tenant Membership */}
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
