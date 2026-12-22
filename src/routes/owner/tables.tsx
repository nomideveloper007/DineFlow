import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  Copy,
  Download,
  Edit3,
  Loader2,
  Plus,
  Power,
  PowerOff,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users,
  Utensils,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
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
import { useViewerSession } from "@/lib/auth/client-auth";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import { generateOrRegenerateTableQrFn, revokeTableQrFn } from "@/modules/qr-codes/qr.functions";
import { generateQrSvgString } from "@/modules/qr-codes/qr-svg";
import type { GeneratedQrResult } from "@/modules/qr-codes/qr.types";
import {
  createTableFn,
  getBranchTablesFn,
  setTableStatusFn,
  updateTableFn,
} from "@/modules/tables/table.functions";
import { tableStatusSchema } from "@/modules/tables/table.schema";
import type { TableWithStatus } from "@/modules/tables/table.types";

const tableFormSchema = z.object({
  tableNumber: z
    .string()
    .trim()
    .min(1, "Table number is required.")
    .max(32, "Table number must be 32 characters or fewer.")
    .regex(/^[A-Za-z0-9-]+$/, "Table number can only contain letters, numbers, and hyphens."),
  displayName: z
    .string()
    .trim()
    .min(1, "Display name is required.")
    .max(120, "Display name must be 120 characters or fewer."),
  capacity: z
    .number()
    .int("Capacity must be a whole number.")
    .min(1, "Capacity must be at least 1 seat.")
    .max(100, "Capacity cannot exceed 100 seats."),
  status: tableStatusSchema,
});
type TableFormValues = z.infer<typeof tableFormSchema>;

export const Route = createFileRoute("/owner/tables")({
  head: () => ({
    meta: [{ title: "Tables & QR Codes — DineFlow" }],
  }),
  component: BranchTablesScreen,
});

function BranchTablesScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [tableDialogOpen, setTableDialogOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<TableWithStatus | null>(null);
  const [tableFormError, setTableFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // QR Management Dialog State
  const [qrDialogTable, setQrDialogTable] = useState<TableWithStatus | null>(null);
  const [generatedQr, setGeneratedQr] = useState<GeneratedQrResult | null>(null);
  const [qrBusy, setQrBusy] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const branches = useMemo(
    () => (branchesQuery.data?.ok ? branchesQuery.data.data : []),
    [branchesQuery.data],
  );

  useEffect(() => {
    if (!selectedBranchId && branches.length > 0 && branches[0]) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches, selectedBranchId]);

  const activeBranch = branches.find((b) => b.id === selectedBranchId) ?? null;

  const tablesQuery = useQuery({
    queryKey: ["dineflow", "owner", "tables", selectedBranchId],
    queryFn: () => getBranchTablesFn({ data: { branchId: selectedBranchId } }),
    enabled: Boolean(selectedBranchId),
  });

  const form = useForm<TableFormValues>({
    resolver: zodResolver(tableFormSchema),
    defaultValues: {
      tableNumber: "",
      displayName: "",
      capacity: 4,
      status: "active",
    },
  });

  const openCreateModal = () => {
    setEditingTable(null);
    setTableFormError(null);
    form.reset({
      tableNumber: "",
      displayName: "",
      capacity: 4,
      status: "active",
    });
    setTableDialogOpen(true);
  };

  const openEditModal = (table: TableWithStatus) => {
    setEditingTable(table);
    setTableFormError(null);
    form.reset({
      tableNumber: table.tableNumber,
      displayName: table.displayName,
      capacity: table.capacity,
      status: table.status,
    });
    setTableDialogOpen(true);
  };

  const openQrDialog = (table: TableWithStatus) => {
    setQrDialogTable(table);
    setGeneratedQr(null);
    setQrError(null);
    setCopiedUrl(false);
  };

  const onSubmitTable = async (values: TableFormValues) => {
    if (!selectedBranchId) return;
    setTableFormError(null);

    if (editingTable) {
      const res = await updateTableFn({
        data: {
          tableId: editingTable.id,
          tableNumber: values.tableNumber,
          displayName: values.displayName,
          capacity: values.capacity,
          status: values.status,
        },
      });
      if (!res.ok) {
        setTableFormError(res.error.message);
        return;
      }
      toast.success(`Table ${values.tableNumber} updated.`);
    } else {
      const res = await createTableFn({
        data: {
          branchId: selectedBranchId,
          tableNumber: values.tableNumber,
          displayName: values.displayName,
          capacity: values.capacity,
        },
      });
      if (!res.ok) {
        setTableFormError(res.error.message);
        return;
      }
      toast.success(`Table ${values.tableNumber} created.`);
    }

    setTableDialogOpen(false);
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "tables", selectedBranchId],
      }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "table-overview"] }),
    ]);
  };

  const handleToggleTableStatus = async (table: TableWithStatus) => {
    setTogglingId(table.id);
    const nextStatus = table.status === "active" ? "inactive" : "active";
    const res = await setTableStatusFn({
      data: { tableId: table.id, status: nextStatus },
    });
    setTogglingId(null);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    toast.success(
      nextStatus === "active"
        ? `Table ${table.tableNumber} activated.`
        : `Table ${table.tableNumber} deactivated. New guest sessions are blocked.`,
    );
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "tables", selectedBranchId],
      }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "table-overview"] }),
    ]);
  };

  const handleGenerateQr = async (table: TableWithStatus) => {
    setQrBusy(true);
    setQrError(null);
    setCopiedUrl(false);

    const res = await generateOrRegenerateTableQrFn({
      data: { tableId: table.id },
    });
    setQrBusy(false);

    if (!res.ok) {
      setQrError(res.error.message);
      return;
    }

    setGeneratedQr(res.data);
    toast.success(
      res.data.revokedPreviousCount > 0
        ? `QR code regenerated for ${table.displayName}. Previous QR is now invalid.`
        : `QR code generated for ${table.displayName}.`,
    );
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "tables", selectedBranchId],
      }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "table-overview"] }),
    ]);
  };

  const handleRevokeQr = async (qrTokenId: string) => {
    setQrBusy(true);
    setQrError(null);
    const res = await revokeTableQrFn({ data: { qrTokenId } });
    setQrBusy(false);

    if (!res.ok) {
      setQrError(res.error.message);
      return;
    }

    setGeneratedQr(null);
    toast.success("QR code revoked. Guests can no longer scan it.");
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "tables", selectedBranchId],
      }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "table-overview"] }),
    ]);
  };

  const qrSvgMarkup = useMemo(() => {
    if (!generatedQr) return "";
    return generateQrSvgString(generatedQr.scanUrl);
  }, [generatedQr]);

  const handleCopyScanUrl = async () => {
    if (!generatedQr) return;
    await navigator.clipboard.writeText(generatedQr.scanUrl);
    setCopiedUrl(true);
    toast.success("QR scan URL copied to clipboard.");
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleDownloadSvg = () => {
    if (!generatedQr || !qrDialogTable || !qrSvgMarkup) return;
    const blob = new Blob([qrSvgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dineflow-table-${qrDialogTable.tableNumber}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    if (!generatedQr || !qrDialogTable || !qrSvgMarkup) return;
    const img = new Image();
    const svgBlob = new Blob([qrSvgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `dineflow-table-${qrDialogTable.tableNumber}-qr.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handlePrintQr = () => {
    if (!generatedQr || !qrDialogTable || !qrSvgMarkup) return;
    const printWin = window.open("", "_blank", "width=520,height=680");
    if (!printWin) {
      toast.error("Please allow pop-ups to print the QR code card.");
      return;
    }
    printWin.document.write(`<!doctype html>
<html>
  <head>
    <title>Table ${qrDialogTable.tableNumber} QR — ${membership?.restaurant.name ?? "DineFlow"}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; background: #fff; color: #0f172a; }
      .card { border: 2px solid #e2e8f0; border-radius: 20px; padding: 32px; text-align: center; width: 340px; }
      .brand { font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #2563eb; }
      .restaurant { font-size: 22px; font-weight: 700; margin: 8px 0 4px; }
      .branch { font-size: 13px; color: #64748b; margin: 0 0 20px; }
      .qr { width: 240px; height: 240px; margin: 0 auto 20px; }
      .qr svg { width: 100%; height: 100%; }
      .table { font-size: 18px; font-weight: 700; margin: 0; }
      .hint { font-size: 12px; color: #475569; margin: 8px 0 0; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="brand">DineFlow Table Check-In</div>
      <div class="restaurant">${membership?.restaurant.name ?? ""}</div>
      <div class="branch">${activeBranch?.name ?? ""}</div>
      <div class="qr">${qrSvgMarkup}</div>
      <p class="table">${qrDialogTable.displayName} (Table ${qrDialogTable.tableNumber})</p>
      <p class="hint">Scan with your phone camera to start your dining session.</p>
    </div>
    <script>window.onload = () => { window.print(); };</script>
  </body>
</html>`);
    printWin.document.close();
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

  const tables = tablesQuery.data?.ok ? tablesQuery.data.data : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Table & QR Management"
        title="Branch Tables & QR Codes"
        description="Manage branch dining tables, generate cryptographically secure QR codes, and monitor table session status."
        actions={
          <Button
            type="button"
            onClick={openCreateModal}
            disabled={!isRestaurantActive || !selectedBranchId}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Table
          </Button>
        }
      />

      {/* Branch Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="branch-select" className="text-sm font-medium text-foreground">
            Branch
          </label>
          <select
            id="branch-select"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="h-9 min-w-[220px] rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-2xs focus:ring-2 focus:ring-ring focus:outline-none"
          >
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name} ({branch.status})
              </option>
            ))}
          </select>
          {activeBranch ? (
            <span className="text-xs text-muted-foreground">
              Geofence: {activeBranch.geofenceRadiusM}m · {activeBranch.timezone}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span>
            <strong className="text-foreground">{tables.length}</strong> tables
          </span>
          <span>
            <strong className="text-emerald-700">
              {tables.filter((t) => t.activeQr !== null).length}
            </strong>{" "}
            active QRs
          </span>
        </div>
      </div>

      {/* Table List */}
      {tablesQuery.isLoading ? (
        <DashboardLoadingSkeleton />
      ) : tablesQuery.data && !tablesQuery.data.ok ? (
        <ErrorAlert
          title="Unable to load tables"
          message={tablesQuery.data.error.message}
          onRetry={() => void tablesQuery.refetch()}
        />
      ) : tables.length === 0 ? (
        <EmptyState
          icon={Utensils}
          title="No tables configured for this branch"
          description="Create your first dining table and generate a secure QR code for guest check-in."
          action={
            <Button type="button" onClick={openCreateModal} disabled={!isRestaurantActive}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create First Table
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3">Table</th>
                  <th className="px-5 py-3">Capacity</th>
                  <th className="px-5 py-3">Table Status</th>
                  <th className="px-5 py-3">QR Code Status</th>
                  <th className="px-5 py-3">Live Sessions</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tables.map((table) => (
                  <tr key={table.id} className="hover:bg-secondary/20">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-foreground">{table.displayName}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        #{table.tableNumber}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1 text-foreground">
                        <Users className="h-3.5 w-3.5 text-muted-foreground" />
                        {table.capacity} seats
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={table.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      {table.activeQr ? (
                        <div className="space-y-0.5">
                          <StatusBadge status="active" />
                          <p className="text-[11px] text-muted-foreground">
                            Issued {new Date(table.activeQr.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      ) : (
                        <StatusBadge status="inactive" />
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                          {table.activeSessionCount} active
                        </span>
                        {table.pendingApprovalCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                            <ShieldAlert className="h-3 w-3" />
                            {table.pendingApprovalCount} pending
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openQrDialog(table)}
                        >
                          <QrCode className="mr-1.5 h-3.5 w-3.5" />
                          QR Code
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(table)}
                          disabled={!isRestaurantActive}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span className="sr-only">Edit table</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleToggleTableStatus(table)}
                          disabled={!isRestaurantActive || togglingId === table.id}
                          title={table.status === "active" ? "Deactivate table" : "Activate table"}
                        >
                          {togglingId === table.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : table.status === "active" ? (
                            <PowerOff className="h-3.5 w-3.5 text-rose-600" />
                          ) : (
                            <Power className="h-3.5 w-3.5 text-emerald-600" />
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

      {/* Create / Edit Table Dialog */}
      <Dialog open={tableDialogOpen} onOpenChange={setTableDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingTable ? "Edit Table" : "Add Branch Table"}</DialogTitle>
            <DialogDescription>
              Table numbers must be unique within {activeBranch?.name ?? "the selected branch"}.
            </DialogDescription>
          </DialogHeader>

          {tableFormError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {tableFormError}
            </div>
          ) : null}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmitTable)} className="space-y-4">
              <FormField
                control={form.control}
                name="tableNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Table Number</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. T-01" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="displayName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Display Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Window Booth 1" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="capacity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Seating Capacity</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={field.value}
                        onBlur={field.onBlur}
                        name={field.name}
                        ref={field.ref}
                        onChange={(e) => field.onChange(Number(e.target.value) || 1)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {editingTable ? (
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <FormControl>
                        <select
                          {...field}
                          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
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
                <Button type="button" variant="outline" onClick={() => setTableDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : null}
                  {editingTable ? "Save Changes" : "Create Table"}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* QR Code Management Dialog */}
      <Dialog
        open={Boolean(qrDialogTable)}
        onOpenChange={(open) => {
          if (!open) {
            setQrDialogTable(null);
            setGeneratedQr(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              QR Code — {qrDialogTable?.displayName} (#{qrDialogTable?.tableNumber})
            </DialogTitle>
            <DialogDescription>
              Opaque tokens are hashed with SHA-256 in the database. Raw QR links are shown only
              when generated or regenerated.
            </DialogDescription>
          </DialogHeader>

          {qrError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {qrError}
            </div>
          ) : null}

          {qrDialogTable ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/40 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">Current QR Status</p>
                  <p className="text-xs text-muted-foreground">
                    {generatedQr
                      ? "Newly generated active QR code ready for download or printing."
                      : qrDialogTable.activeQr
                        ? `Active token created on ${new Date(qrDialogTable.activeQr.createdAt).toLocaleString()}`
                        : "No active QR code assigned to this table."}
                  </p>
                </div>
                <StatusBadge
                  status={generatedQr || qrDialogTable.activeQr ? "active" : "inactive"}
                />
              </div>

              {generatedQr ? (
                <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-5 text-center">
                  <div
                    className="mx-auto h-52 w-52 rounded-xl border border-border bg-white p-3 shadow-xs"
                    dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                  />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-foreground">
                      One-Time QR Scan URL (save or print now)
                    </p>
                    <p className="break-all rounded-md border border-border bg-white px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                      {generatedQr.scanUrl}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleCopyScanUrl()}
                    >
                      {copiedUrl ? (
                        <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      {copiedUrl ? "Copied" : "Copy Link"}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={handleDownloadPng}>
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download PNG
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={handleDownloadSvg}>
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download SVG
                    </Button>
                    <Button type="button" size="sm" onClick={handlePrintQr}>
                      <Printer className="mr-1.5 h-3.5 w-3.5" />
                      Print Card
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-6 text-center text-xs text-muted-foreground">
                  {qrDialogTable.activeQr
                    ? "For security, the existing raw QR token cannot be retrieved from its hash. Click Regenerate QR to issue a new printable QR code (this immediately invalidates the old code)."
                    : "Click Generate QR Code below to create a secure, printable QR code for this table."}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div>
                  {(generatedQr?.qrTokenId ?? qrDialogTable.activeQr?.id) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      disabled={qrBusy || !isRestaurantActive}
                      onClick={() => {
                        const id = generatedQr?.qrTokenId ?? qrDialogTable.activeQr?.id;
                        if (id) void handleRevokeQr(id);
                      }}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Revoke QR
                    </Button>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setQrDialogTable(null);
                      setGeneratedQr(null);
                    }}
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    disabled={qrBusy || !isRestaurantActive}
                    onClick={() => void handleGenerateQr(qrDialogTable)}
                  >
                    {qrBusy ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1.5 h-4 w-4" />
                    )}
                    {generatedQr || qrDialogTable.activeQr ? "Regenerate QR" : "Generate QR"}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
