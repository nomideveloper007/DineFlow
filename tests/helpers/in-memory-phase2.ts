import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import type { GuestSessionRepository } from "@/modules/guest-sessions/guest-session.repository.server";
import type {
  GuestSessionContext,
  SecurityEventInput,
  SessionVerificationRecordInput,
} from "@/modules/guest-sessions/guest-session.types";
import type { QrRepository } from "@/modules/qr-codes/qr.repository.server";
import type { QrLookupRecord, QrTokenRecord } from "@/modules/qr-codes/qr.types";
import type { SessionApprovalRepository } from "@/modules/session-approval/approval.repository.server";
import type {
  SessionVerificationHistoryItem,
  StaffDecisionResult,
  StaffSessionReviewItem,
} from "@/modules/session-approval/approval.types";
import type { TableRepository } from "@/modules/tables/table.repository.server";
import type {
  RestaurantTableOverview,
  TableRecord,
  TableWithStatus,
} from "@/modules/tables/table.types";
import type {
  CustomerSessionStatus,
  JsonObject,
  QrTokenStatus,
  SessionVerificationStatus,
} from "@/types/domain";
import { InMemoryDineFlowHarness } from "./in-memory-platform";

interface StoredQrToken extends QrTokenRecord {
  tokenHash: string;
}

interface StoredCustomerSession {
  id: string;
  restaurantId: string;
  branchId: string;
  tableId: string;
  qrTokenId: string;
  sessionTokenHash: string;
  status: CustomerSessionStatus;
  verificationStatus: SessionVerificationStatus;
  riskScore: number;
  riskReasons: string[];
  clientFingerprintHash: string | null;
  ipHash: string | null;
  userAgent: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  decisionNote: string | null;
  expiresAt: string;
  createdAt: string;
  lastActivityAt: string;
}

interface StoredVerification extends SessionVerificationHistoryItem {
  restaurantId: string;
  branchId: string;
  sessionId: string;
}

export class InMemoryPhase2Harness {
  public readonly base: InMemoryDineFlowHarness;
  public readonly tables = new Map<string, TableRecord>();
  public readonly qrTokens = new Map<string, StoredQrToken>();
  public readonly sessions = new Map<string, StoredCustomerSession>();
  public readonly verifications: StoredVerification[] = [];
  public readonly securityEvents: Array<SecurityEventInput & { id: string; createdAt: string }> =
    [];
  public readonly tableSessionEvents: Array<{
    id: string;
    restaurantId: string;
    branchId: string;
    tableId: string;
    sessionId: string | null;
    actorId: string | null;
    eventType: string;
    metadata: JsonObject;
    createdAt: string;
  }> = [];

  constructor(base = new InMemoryDineFlowHarness()) {
    this.base = base;
  }

  private hydrateSession(s: StoredCustomerSession): GuestSessionContext | null {
    const restaurant = this.base.restaurants.get(s.restaurantId);
    const branch = this.base.branches.get(s.branchId);
    const table = this.tables.get(s.tableId);
    if (!restaurant || !branch || !table) return null;

    return {
      id: s.id,
      restaurantId: s.restaurantId,
      branchId: s.branchId,
      tableId: s.tableId,
      qrTokenId: s.qrTokenId,
      status: s.status,
      verificationStatus: s.verificationStatus,
      riskScore: s.riskScore,
      riskReasons: [...s.riskReasons],
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
      lastActivityAt: s.lastActivityAt,
      decisionNote: s.decisionNote,
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
      branchName: branch.name,
      branchAddress: branch.address,
      branchLatitude: branch.latitude,
      branchLongitude: branch.longitude,
      branchGeofenceRadiusM: branch.geofenceRadiusM,
      branchTimezone: branch.timezone,
      tableNumber: table.tableNumber,
      tableDisplayName: table.displayName,
      tableCapacity: table.capacity,
    };
  }

  public readonly tableRepo: TableRepository = {
    findById: async (tableId) => this.tables.get(tableId) ?? null,

    findByBranchAndNumber: async (branchId, tableNumber) => {
      const normalized = tableNumber.trim().toLowerCase();
      for (const t of this.tables.values()) {
        if (t.branchId === branchId && t.tableNumber.trim().toLowerCase() === normalized) {
          return t;
        }
      }
      return null;
    },

    listByBranchWithStatus: async (branchId): Promise<TableWithStatus[]> => {
      const nowMs = Date.now();
      return Array.from(this.tables.values())
        .filter((t) => t.branchId === branchId)
        .map((t) => {
          const activeQr =
            Array.from(this.qrTokens.values()).find(
              (q) => q.tableId === t.id && q.status === "active",
            ) ?? null;
          const liveSessions = Array.from(this.sessions.values()).filter(
            (s) =>
              s.tableId === t.id &&
              new Date(s.expiresAt).getTime() > nowMs &&
              ["pending_verification", "active", "pending_staff_approval"].includes(s.status),
          );
          const latest = liveSessions[0] ?? null;
          return {
            ...t,
            activeQr: activeQr
              ? {
                  id: activeQr.id,
                  status: activeQr.status,
                  expiresAt: activeQr.expiresAt,
                  createdAt: activeQr.createdAt,
                }
              : null,
            activeSessionCount: liveSessions.filter((s) => s.status === "active").length,
            pendingApprovalCount: liveSessions.filter((s) => s.status === "pending_staff_approval")
              .length,
            latestSession: latest
              ? {
                  id: latest.id,
                  status: latest.status,
                  verificationStatus: latest.verificationStatus,
                  riskScore: latest.riskScore,
                  createdAt: latest.createdAt,
                  expiresAt: latest.expiresAt,
                }
              : null,
          };
        });
    },

    getRestaurantOverview: async (restaurantId): Promise<RestaurantTableOverview> => {
      const nowMs = Date.now();
      const tables = Array.from(this.tables.values()).filter(
        (t) => t.restaurantId === restaurantId,
      );
      const activeTables = tables.filter((t) => t.status === "active").length;
      const qrTables = new Set(
        Array.from(this.qrTokens.values())
          .filter((q) => q.restaurantId === restaurantId && q.status === "active")
          .map((q) => q.tableId),
      );
      const liveSessions = Array.from(this.sessions.values()).filter(
        (s) => s.restaurantId === restaurantId && new Date(s.expiresAt).getTime() > nowMs,
      );
      return {
        totalTables: tables.length,
        activeTables,
        inactiveTables: tables.length - activeTables,
        tablesWithActiveQr: qrTables.size,
        tablesWithoutQr: Math.max(0, tables.length - qrTables.size),
        pendingStaffApprovals: liveSessions.filter((s) => s.status === "pending_staff_approval")
          .length,
        activeGuestSessions: liveSessions.filter((s) => s.status === "active").length,
      };
    },

    create: async (input, actor) => {
      const dup = await this.tableRepo.findByBranchAndNumber(input.branchId, input.tableNumber);
      if (dup) {
        throw new ConflictError(`Table "${input.tableNumber}" already exists in this branch.`);
      }
      const now = new Date().toISOString();
      const record: TableRecord = {
        id: randomUUID(),
        restaurantId: input.restaurantId,
        branchId: input.branchId,
        tableNumber: input.tableNumber,
        displayName: input.displayName,
        capacity: input.capacity,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };
      this.tables.set(record.id, record);
      this.base.auditLogs.unshift({
        id: randomUUID(),
        restaurantId: record.restaurantId,
        actorId: actor.userId,
        action: "table.created",
        entityType: "table",
        entityId: record.id,
        metadata: { branch_id: record.branchId, table_number: record.tableNumber },
        createdAt: now,
      });
      return record;
    },

    update: async (input) => {
      const current = this.tables.get(input.tableId);
      if (!current) throw new NotFoundError("Table not found.");
      const updated: TableRecord = {
        ...current,
        tableNumber: input.tableNumber,
        displayName: input.displayName,
        capacity: input.capacity,
        status: input.status,
        updatedAt: new Date().toISOString(),
      };
      this.tables.set(updated.id, updated);
      return updated;
    },

    updateStatus: async (tableId, status) => {
      const current = this.tables.get(tableId);
      if (!current) throw new NotFoundError("Table not found.");
      const updated: TableRecord = {
        ...current,
        status,
        updatedAt: new Date().toISOString(),
      };
      this.tables.set(updated.id, updated);
      return updated;
    },
  };

  public readonly qrRepo: QrRepository = {
    regenerateAtomic: async (input) => {
      const table = this.tables.get(input.tableId);
      if (!table) throw new NotFoundError("Table not found.");

      const now = new Date().toISOString();
      let revokedPreviousCount = 0;
      for (const qr of this.qrTokens.values()) {
        if (qr.tableId === table.id && qr.status === "active") {
          qr.status = "revoked";
          qr.revokedAt = now;
          qr.revokedBy = input.actorId;
          revokedPreviousCount += 1;
        }
      }

      const id = randomUUID();
      this.qrTokens.set(id, {
        id,
        restaurantId: table.restaurantId,
        branchId: table.branchId,
        tableId: table.id,
        tokenHash: input.tokenHash,
        status: "active",
        expiresAt: input.expiresAt,
        createdBy: input.actorId,
        createdAt: now,
        revokedAt: null,
        revokedBy: null,
      });

      this.base.auditLogs.unshift({
        id: randomUUID(),
        restaurantId: table.restaurantId,
        actorId: input.actorId,
        action: revokedPreviousCount > 0 ? "qr_token.regenerated" : "qr_token.generated",
        entityType: "qr_token",
        entityId: id,
        metadata: { table_id: table.id, revoked_previous: revokedPreviousCount > 0 },
        createdAt: now,
      });

      return {
        qrTokenId: id,
        tableId: table.id,
        branchId: table.branchId,
        restaurantId: table.restaurantId,
        revokedPreviousCount,
      };
    },

    findById: async (qrTokenId) => this.qrTokens.get(qrTokenId) ?? null,

    findLookupByTokenHash: async (tokenHash): Promise<QrLookupRecord | null> => {
      const qr = Array.from(this.qrTokens.values()).find((q) => q.tokenHash === tokenHash);
      if (!qr) return null;
      const table = this.tables.get(qr.tableId);
      const branch = this.base.branches.get(qr.branchId);
      const restaurant = this.base.restaurants.get(qr.restaurantId);
      if (!table || !branch || !restaurant) return null;

      return {
        id: qr.id,
        restaurantId: qr.restaurantId,
        branchId: qr.branchId,
        tableId: qr.tableId,
        tokenHash: qr.tokenHash,
        status: qr.status as QrTokenStatus,
        expiresAt: qr.expiresAt,
        table: {
          id: table.id,
          tableNumber: table.tableNumber,
          displayName: table.displayName,
          capacity: table.capacity,
          status: table.status,
        },
        branch: {
          id: branch.id,
          name: branch.name,
          address: branch.address,
          latitude: branch.latitude,
          longitude: branch.longitude,
          geofenceRadiusM: branch.geofenceRadiusM,
          timezone: branch.timezone,
          status: branch.status,
        },
        restaurant: {
          id: restaurant.id,
          name: restaurant.name,
          slug: restaurant.slug,
          status: restaurant.status,
        },
      };
    },

    markExpired: async (qrTokenId) => {
      const qr = this.qrTokens.get(qrTokenId);
      if (qr && qr.status === "active") qr.status = "expired";
    },

    revoke: async (qrTokenId, actorId) => {
      const qr = this.qrTokens.get(qrTokenId);
      if (!qr || qr.status !== "active") throw new NotFoundError("Active QR token not found.");
      const now = new Date().toISOString();
      qr.status = "revoked";
      qr.revokedAt = now;
      qr.revokedBy = actorId;
      this.base.auditLogs.unshift({
        id: randomUUID(),
        restaurantId: qr.restaurantId,
        actorId,
        action: "qr_token.revoked",
        entityType: "qr_token",
        entityId: qr.id,
        metadata: { table_id: qr.tableId },
        createdAt: now,
      });
    },
  };

  public readonly sessionRepo: GuestSessionRepository = {
    findBySessionTokenHash: async (tokenHash) => {
      const match = Array.from(this.sessions.values()).find(
        (s) => s.sessionTokenHash === tokenHash,
      );
      return match ? this.hydrateSession(match) : null;
    },

    findById: async (sessionId) => {
      const match = this.sessions.get(sessionId);
      return match ? this.hydrateSession(match) : null;
    },

    createSession: async (input) => {
      const now = new Date().toISOString();
      const stored: StoredCustomerSession = {
        id: randomUUID(),
        restaurantId: input.restaurantId,
        branchId: input.branchId,
        tableId: input.tableId,
        qrTokenId: input.qrTokenId,
        sessionTokenHash: input.sessionTokenHash,
        status: "pending_verification",
        verificationStatus: "unverified",
        riskScore: 0,
        riskReasons: [],
        clientFingerprintHash: input.clientFingerprintHash,
        ipHash: input.ipHash,
        userAgent: input.userAgent,
        approvedBy: null,
        approvedAt: null,
        rejectedBy: null,
        rejectedAt: null,
        decisionNote: null,
        expiresAt: input.expiresAt,
        createdAt: now,
        lastActivityAt: now,
      };
      this.sessions.set(stored.id, stored);
      const hydrated = this.hydrateSession(stored);
      if (!hydrated) throw new Error("Failed to hydrate session.");
      return hydrated;
    },

    markExpired: async (sessionId) => {
      const s = this.sessions.get(sessionId);
      if (s) s.status = "expired";
    },

    touchActivity: async (sessionId) => {
      const s = this.sessions.get(sessionId);
      if (s) s.lastActivityAt = new Date().toISOString();
    },

    updateAfterVerification: async (input) => {
      const s = this.sessions.get(input.sessionId);
      if (!s) throw new NotFoundError("Session not found.");
      s.status = input.status;
      s.verificationStatus = input.verificationStatus;
      s.riskScore = input.riskScore;
      s.riskReasons = [...input.riskReasons];
      s.lastActivityAt = new Date().toISOString();
      const hydrated = this.hydrateSession(s);
      if (!hydrated) throw new Error("Failed to hydrate session.");
      return hydrated;
    },

    recordVerificationAttempt: async (input: SessionVerificationRecordInput) => {
      this.verifications.unshift({
        id: randomUUID(),
        restaurantId: input.restaurantId,
        branchId: input.branchId,
        sessionId: input.sessionId,
        attemptNumber: input.attemptNumber,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyM: input.accuracyM,
        distanceM: input.distanceM,
        geofenceRadiusM: input.geofenceRadiusM,
        gpsStatus: input.gpsStatus,
        result: input.result,
        riskScore: input.riskScore,
        riskReasons: [...input.riskReasons],
        createdAt: new Date().toISOString(),
      });
    },

    countVerificationAttempts: async (sessionId) => {
      const rows = this.verifications.filter((v) => v.sessionId === sessionId);
      return {
        total: rows.length,
        failed: rows.filter((v) => v.result !== "verified").length,
      };
    },

    countRecentSessionsFromIp: async (ipHash, sinceIso) => {
      const sinceMs = new Date(sinceIso).getTime();
      return Array.from(this.sessions.values()).filter(
        (s) => s.ipHash === ipHash && new Date(s.createdAt).getTime() >= sinceMs,
      ).length;
    },

    countActiveSessionsOnTable: async (tableId, nowIso, excludeSessionId) => {
      const nowMs = new Date(nowIso).getTime();
      return Array.from(this.sessions.values()).filter(
        (s) =>
          s.tableId === tableId &&
          s.id !== excludeSessionId &&
          new Date(s.expiresAt).getTime() > nowMs &&
          ["pending_verification", "active", "pending_staff_approval"].includes(s.status),
      ).length;
    },

    countRecentInvalidQrScansFromIp: async (ipHash, sinceIso) => {
      const sinceMs = new Date(sinceIso).getTime();
      return this.securityEvents.filter(
        (e) =>
          e.ipHash === ipHash &&
          e.eventType === "qr.invalid_scan" &&
          new Date(e.createdAt).getTime() >= sinceMs,
      ).length;
    },

    recordSecurityEvent: async (input) => {
      this.securityEvents.unshift({
        ...input,
        id: randomUUID(),
        createdAt: new Date().toISOString(),
      });
    },

    recordTableSessionEvent: async (input) => {
      this.tableSessionEvents.unshift({
        id: randomUUID(),
        restaurantId: input.restaurantId,
        branchId: input.branchId,
        tableId: input.tableId,
        sessionId: input.sessionId ?? null,
        actorId: input.actorId ?? null,
        eventType: input.eventType,
        metadata: input.metadata ?? {},
        createdAt: new Date().toISOString(),
      });
    },
  };

  public readonly approvalRepo: SessionApprovalRepository = {
    findSessionOwnership: async (sessionId) => {
      const s = this.sessions.get(sessionId);
      if (!s) return null;
      return {
        id: s.id,
        restaurantId: s.restaurantId,
        branchId: s.branchId,
        status: s.status,
      };
    },

    listSessionsForReview: async (input): Promise<StaffSessionReviewItem[]> => {
      return Array.from(this.sessions.values())
        .filter((s) => {
          if (s.restaurantId !== input.restaurantId) return false;
          if (input.branchId && s.branchId !== input.branchId) return false;
          if (input.statusFilter !== "all" && s.status !== input.statusFilter) return false;
          return true;
        })
        .map((s) => {
          const branch = this.base.branches.get(s.branchId);
          const table = this.tables.get(s.tableId);
          return {
            id: s.id,
            restaurantId: s.restaurantId,
            branchId: s.branchId,
            branchName: branch?.name ?? "Branch",
            tableId: s.tableId,
            tableNumber: table?.tableNumber ?? "—",
            tableDisplayName: table?.displayName ?? "Table",
            status: s.status,
            verificationStatus: s.verificationStatus,
            riskScore: s.riskScore,
            riskReasons: [...s.riskReasons],
            decisionNote: s.decisionNote,
            approvedBy: s.approvedBy,
            approvedAt: s.approvedAt,
            rejectedBy: s.rejectedBy,
            rejectedAt: s.rejectedAt,
            expiresAt: s.expiresAt,
            createdAt: s.createdAt,
            lastActivityAt: s.lastActivityAt,
            verifications: this.verifications.filter((v) => v.sessionId === s.id),
          };
        });
    },

    decideSessionAtomic: async (input): Promise<StaffDecisionResult> => {
      const s = this.sessions.get(input.sessionId);
      if (!s) throw new NotFoundError("Guest session not found.");
      const now = new Date().toISOString();

      if (input.decision === "approve") {
        if (s.status !== "pending_staff_approval") {
          throw new ValidationError("Only sessions awaiting staff approval can be approved.");
        }
        s.status = "active";
        s.verificationStatus = "staff_approved";
        s.approvedBy = input.actorId;
        s.approvedAt = now;
        s.decisionNote = input.note ?? null;
      } else if (input.decision === "reject") {
        if (!["pending_staff_approval", "pending_verification"].includes(s.status)) {
          throw new ValidationError("Only pending sessions can be rejected.");
        }
        s.status = "rejected";
        s.verificationStatus = "staff_rejected";
        s.rejectedBy = input.actorId;
        s.rejectedAt = now;
        s.decisionNote = input.note ?? null;
      } else {
        if (["revoked", "expired", "rejected"].includes(s.status)) {
          throw new ValidationError("Session is already terminated.");
        }
        s.status = "revoked";
        s.rejectedBy = input.actorId;
        s.rejectedAt = now;
        s.decisionNote = input.note ?? null;
      }

      const action =
        input.decision === "approve"
          ? "session.staff_approved"
          : input.decision === "reject"
            ? "session.staff_rejected"
            : "session.revoked";

      this.base.auditLogs.unshift({
        id: randomUUID(),
        restaurantId: s.restaurantId,
        actorId: input.actorId,
        action,
        entityType: "customer_session",
        entityId: s.id,
        metadata: { decision: input.decision, note: input.note ?? null },
        createdAt: now,
      });

      return {
        sessionId: s.id,
        status: s.status,
        verificationStatus: s.verificationStatus,
      };
    },
  };
}
