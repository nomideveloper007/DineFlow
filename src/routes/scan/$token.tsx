import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PublicGuestSessionView } from "@/modules/guest-sessions/guest-session.types";
import type { LocationVerificationResult } from "@/modules/location-verification/location.types";

export const Route = createFileRoute("/scan/$token")({
  head: () => ({
    meta: [{ title: "Table Check-In — DineFlow" }],
  }),
  component: GuestScanLandingScreen,
});

type ScreenPhase = "validating_qr" | "qr_error" | "session_ready";

function GuestScanLandingScreen() {
  const { token } = Route.useParams();

  const [phase, setPhase] = useState<ScreenPhase>("validating_qr");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [session, setSession] = useState<PublicGuestSessionView | null>(null);
  const [verifyingGps, setVerifyingGps] = useState(false);
  const [verificationFeedback, setVerificationFeedback] =
    useState<LocationVerificationResult | null>(null);
  const [gpsErrorBanner, setGpsErrorBanner] = useState<string | null>(null);

  const initializeSession = useCallback(async () => {
    setPhase("validating_qr");
    setErrorMessage(null);
    setGpsErrorBanner(null);

    try {
      const response = await fetch("/api/guest/scan", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const payload = (await response.json()) as
        | { ok: true; data: { session: PublicGuestSessionView; reusedExistingSession: boolean } }
        | { ok: false; error: { message: string } };

      if (!payload.ok) {
        setErrorMessage(payload.error.message);
        setPhase("qr_error");
        return;
      }

      setSession(payload.data.session);
      setPhase("session_ready");
    } catch {
      setErrorMessage("Unable to connect to DineFlow. Please check your connection and try again.");
      setPhase("qr_error");
    }
  }, [token]);

  useEffect(() => {
    void initializeSession();
  }, [initializeSession]);

  const pollSessionStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/guest/session", {
        method: "GET",
        credentials: "same-origin",
      });
      const payload = (await response.json()) as
        { ok: true; data: PublicGuestSessionView } | { ok: false; error: { message: string } };

      if (payload.ok) {
        setSession(payload.data);
      }
    } catch {
      // Transient polling errors are ignored; next interval retries
    }
  }, []);

  // Live polling while awaiting staff approval so guest sees approval/rejection automatically
  useEffect(() => {
    if (session?.status !== "pending_staff_approval") return;
    const interval = setInterval(() => {
      void pollSessionStatus();
    }, 5000);
    return () => clearInterval(interval);
  }, [session?.status, pollSessionStatus]);

  const submitLocationVerification = async (
    body:
      | { outcome: "coordinates"; latitude: number; longitude: number; accuracyM: number }
      | {
          outcome: "permission_denied" | "position_unavailable" | "timeout";
          errorMessage?: string;
        },
  ) => {
    try {
      const response = await fetch("/api/guest/verify-location", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as
        { ok: true; data: LocationVerificationResult } | { ok: false; error: { message: string } };

      if (!payload.ok) {
        setGpsErrorBanner(payload.error.message);
        return;
      }

      setVerificationFeedback(payload.data);
      setSession(payload.data.session);
    } catch {
      setGpsErrorBanner("Failed to verify your location with the server. Please try again.");
    } finally {
      setVerifyingGps(false);
    }
  };

  const handleRequestGps = () => {
    setVerifyingGps(true);
    setGpsErrorBanner(null);

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      void submitLocationVerification({
        outcome: "position_unavailable",
        errorMessage: "Browser does not support Geolocation API.",
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        void submitLocationVerification({
          outcome: "coordinates",
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: position.coords.accuracy,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          void submitLocationVerification({
            outcome: "permission_denied",
            errorMessage: err.message,
          });
        } else if (err.code === err.TIMEOUT) {
          void submitLocationVerification({
            outcome: "timeout",
            errorMessage: err.message,
          });
        } else {
          void submitLocationVerification({
            outcome: "position_unavailable",
            errorMessage: err.message,
          });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 0,
      },
    );
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        {session?.restaurant.logoUrl ? (
          <img
            src={session.restaurant.logoUrl}
            alt={session.restaurant.name}
            className="h-12 w-12 rounded-xl border border-border bg-white object-cover shadow-xs"
          />
        ) : (
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
        )}
        <div>
          <span className="text-lg font-bold tracking-tight text-foreground">
            {session?.restaurant.name ?? "DineFlow"}
          </span>
          <p className="text-xs text-muted-foreground">
            {session ? `${session.branch.name} · Table Check-In` : "Secure Table Check-In"}
          </p>
        </div>
      </div>

      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        {/* Phase 1: Validating QR Token */}
        {phase === "validating_qr" ? (
          <div className="py-8 text-center">
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-primary" />
            <h1 className="mt-4 text-lg font-bold text-foreground">Validating table QR code…</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Creating your secure temporary dining session.
            </p>
          </div>
        ) : null}

        {/* Phase 2: Invalid / Expired / Revoked / Inactive QR */}
        {phase === "qr_error" ? (
          <div className="py-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <XCircle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-foreground">QR Code Unavailable</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {errorMessage ?? "This table QR code cannot be used right now."}
            </p>
            <div className="mt-6 flex justify-center">
              <Button type="button" variant="outline" onClick={() => void initializeSession()}>
                <RefreshCw className="mr-1.5 h-4 w-4" />
                Try Again
              </Button>
            </div>
          </div>
        ) : null}

        {/* Phase 3: Guest Session States */}
        {phase === "session_ready" && session ? (
          <div className="space-y-6">
            {/* Table & Restaurant Header */}
            <div className="rounded-xl border border-border bg-secondary/40 p-4">
              <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                {session.restaurant.name}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">{session.branch.name}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-md border border-border bg-white px-2 py-0.5 font-semibold text-foreground">
                  {session.table.displayName} (#{session.table.tableNumber})
                </span>
                <span>·</span>
                <span>Up to {session.table.capacity} guests</span>
              </div>
            </div>

            {gpsErrorBanner ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {gpsErrorBanner}
              </div>
            ) : null}

            {/* State A: Pending Location Verification */}
            {session.status === "pending_verification" ? (
              <div className="space-y-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-primary">
                  <MapPin className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-foreground">
                    Confirm You Are at the Table
                  </h1>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    To protect tables from remote or accidental orders, please share your location
                    for a quick one-time check against {session.branch.name}.
                  </p>
                </div>

                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={verifyingGps}
                  onClick={handleRequestGps}
                >
                  {verifyingGps ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Verifying Location…
                    </>
                  ) : (
                    <>
                      <MapPin className="mr-2 h-4 w-4" />
                      Verify My Location
                    </>
                  )}
                </Button>

                <button
                  type="button"
                  disabled={verifyingGps}
                  onClick={() => {
                    setVerifyingGps(true);
                    void submitLocationVerification({
                      outcome: "permission_denied",
                      errorMessage: "Customer requested manual staff verification.",
                    });
                  }}
                  className="text-xs font-medium text-muted-foreground underline hover:text-foreground"
                >
                  Can&apos;t share location? Request staff confirmation
                </button>
              </div>
            ) : null}

            {/* State B: Verified Active Session */}
            {session.status === "active" ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-foreground">Table Session Verified</h1>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {session.verificationStatus === "staff_approved"
                      ? "Your table check-in was confirmed by restaurant staff."
                      : "Your location was verified within the restaurant geofence."}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs text-emerald-900">
                  <div className="flex items-center gap-2 font-semibold">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Active Dining Session
                  </div>
                  <p className="mt-1">
                    Session valid until {new Date(session.expiresAt).toLocaleTimeString()}. You can
                    now browse the menu and place orders for your table.
                  </p>
                </div>
                <Button asChild size="lg" className="w-full">
                  <Link to="/order">
                    <UtensilsCrossed className="mr-2 h-4 w-4" />
                    Browse Menu &amp; Order
                  </Link>
                </Button>
              </div>
            ) : null}

            {/* State C: Pending Staff Approval */}
            {session.status === "pending_staff_approval" ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-foreground">Waiting for Staff Approval</h1>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    We couldn&apos;t automatically verify your table check-in. A staff member at{" "}
                    {session.branch.name} has been notified and can approve your session in seconds.
                  </p>
                </div>

                {session.riskReasons.length > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-left text-xs text-amber-900">
                    <p className="font-semibold">Why confirmation is needed:</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {session.riskReasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {verificationFeedback?.distanceMeters !== null &&
                verificationFeedback?.distanceMeters !== undefined ? (
                  <p className="text-xs text-muted-foreground">
                    Measured distance: {Math.round(verificationFeedback.distanceMeters)}m (branch
                    limit: {verificationFeedback.geofenceRadiusM}m)
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void pollSessionStatus()}
                  >
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    Check Status
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={verifyingGps}
                    onClick={handleRequestGps}
                  >
                    <MapPin className="mr-1.5 h-3.5 w-3.5" />
                    Retry GPS
                  </Button>
                </div>
              </div>
            ) : null}

            {/* State D: Rejected / Revoked / Expired */}
            {session.status === "rejected" ||
            session.status === "revoked" ||
            session.status === "expired" ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                  {session.status === "expired" ? (
                    <Clock className="h-6 w-6" />
                  ) : (
                    <AlertTriangle className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <h1 className="text-lg font-bold text-foreground">
                    {session.status === "expired"
                      ? "Table Session Expired"
                      : session.status === "revoked"
                        ? "Table Session Ended"
                        : "Check-In Not Approved"}
                  </h1>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {session.status === "expired"
                      ? "Your temporary dining session has expired. Scan the table QR code again to start a new session."
                      : session.status === "revoked"
                        ? "This dining session was ended by restaurant staff."
                        : "Restaurant staff were unable to confirm this table check-in. Please ask your server for help."}
                  </p>
                  {session.decisionNote ? (
                    <p className="mt-2 rounded-lg bg-secondary p-2.5 text-xs text-foreground">
                      Staff note: {session.decisionNote}
                    </p>
                  ) : null}
                </div>
                <Button type="button" variant="outline" onClick={() => void initializeSession()}>
                  <RefreshCw className="mr-1.5 h-4 w-4" />
                  Start New Check-In
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        Protected by DineFlow Multi-Tenant Session Security · No account required
      </p>
    </div>
  );
}
