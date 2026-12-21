import { randomUUID } from "node:crypto";
import type {
  AuthorizationRepository,
  BranchOwnershipRecord,
} from "@/lib/authorization/authorization.server";
import type { EmailDeliveryResult, SendInvitationEmailInput } from "@/lib/email/resend.server";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import type { BranchRepository } from "@/modules/branches/branch.repository.server";
import type { BranchRecord } from "@/modules/branches/branch.types";
import type { InvitationRepository } from "@/modules/invitations/invitation.repository.server";
import type {
  AcceptInvitationResult,
  InvitationRecord,
} from "@/modules/invitations/invitation.types";
import type {
  RestaurantRepository,
  TransactionalCreateIds,
  TransactionalCreateParams,
} from "@/modules/restaurants/restaurant.repository.server";
import type {
  RestaurantDetail,
  RestaurantListItem,
  RestaurantRecord,
} from "@/modules/restaurants/restaurant.types";
import type {
  AuditLogEntry,
  AuthenticatedUser,
  InvitationStatus,
  RestaurantMembership,
  RestaurantRole,
  RestaurantStatus,
} from "@/types/domain";

interface StoredInvitation {
  id: string;
  restaurantId: string;
  email: string;
  role: RestaurantRole;
  tokenHash: string;
  status: InvitationStatus;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
}

interface StoredMembership {
  id: string;
  restaurantId: string;
  userId: string;
  role: RestaurantRole;
  status: "active" | "inactive";
  createdAt: string;
}

export class InMemoryDineFlowHarness {
  public readonly usersByToken = new Map<string, AuthenticatedUser>();
  public readonly usersById = new Map<string, AuthenticatedUser>();
  public readonly platformAdmins = new Set<string>();
  public readonly restaurants = new Map<string, RestaurantRecord>();
  public readonly branches = new Map<string, BranchRecord>();
  public readonly memberships: StoredMembership[] = [];
  public readonly invitations = new Map<string, StoredInvitation>();
  public readonly auditLogs: AuditLogEntry[] = [];
  public readonly sentEmails: Array<SendInvitationEmailInput & { inviteUrl: string }> = [];

  public registerUser(input: {
    id?: string;
    email: string;
    fullName: string;
    phone?: string | null;
    emailConfirmed?: boolean;
    isPlatformAdmin?: boolean;
  }): { user: AuthenticatedUser; token: string; request: (method?: string) => Request } {
    const id = input.id ?? randomUUID();
    const user: AuthenticatedUser = {
      id,
      email: input.email.toLowerCase(),
      emailConfirmed: input.emailConfirmed ?? true,
      fullName: input.fullName,
      phone: input.phone ?? null,
    };
    // Valid 3-segment JWT-shaped bearer token for extractBearerToken()
    const token = `header.${Buffer.from(id).toString("base64url")}.sig`;
    this.usersById.set(id, user);
    this.usersByToken.set(token, user);
    if (input.isPlatformAdmin) {
      this.platformAdmins.add(id);
    }

    const request = (method = "POST") =>
      new Request("http://localhost:5173/api/test", {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Origin: "http://localhost:5173",
        },
      });

    return { user, token, request };
  }

  public sendEmail = async (input: SendInvitationEmailInput): Promise<EmailDeliveryResult> => {
    const inviteUrl = `http://localhost:5173/accept-invitation?token=${input.rawToken}`;
    this.sentEmails.push({ ...input, inviteUrl });
    return {
      delivered: true,
      mode: "resend",
      inviteUrl,
      providerMessageId: `msg_${randomUUID()}`,
    };
  };

  private recordAudit(entry: Omit<AuditLogEntry, "id" | "createdAt">) {
    this.auditLogs.unshift({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      ...entry,
    });
  }

  public readonly authRepo: AuthorizationRepository = {
    resolveUserFromToken: async (token: string) => this.usersByToken.get(token) ?? null,
    isPlatformAdmin: async (userId: string) => this.platformAdmins.has(userId),
    hasAnyPlatformAdmin: async () => this.platformAdmins.size > 0,
    hasPendingAdminBootstrapForEmail: async () => false,
    getMembership: async (userId: string, restaurantId: string) => {
      const m = this.memberships.find(
        (item) => item.userId === userId && item.restaurantId === restaurantId,
      );
      if (!m) return null;
      const r = this.restaurants.get(restaurantId);
      if (!r) return null;
      return this.toRestaurantMembership(m, r);
    },
    listUserMemberships: async (userId: string) => {
      const result: RestaurantMembership[] = [];
      for (const m of this.memberships) {
        if (m.userId === userId && m.status === "active") {
          const r = this.restaurants.get(m.restaurantId);
          if (r) result.push(this.toRestaurantMembership(m, r));
        }
      }
      return result;
    },
    getBranchOwnership: async (branchId: string): Promise<BranchOwnershipRecord | null> => {
      const b = this.branches.get(branchId);
      if (!b) return null;
      const r = this.restaurants.get(b.restaurantId);
      if (!r) return null;
      return {
        id: b.id,
        restaurantId: b.restaurantId,
        status: b.status,
        restaurantStatus: r.status,
      };
    },
  };

  private toRestaurantMembership(m: StoredMembership, r: RestaurantRecord): RestaurantMembership {
    return {
      id: m.id,
      restaurantId: m.restaurantId,
      userId: m.userId,
      role: m.role,
      status: m.status,
      createdAt: m.createdAt,
      restaurant: {
        id: r.id,
        name: r.name,
        slug: r.slug,
        email: r.email,
        phone: r.phone,
        address: r.address,
        status: r.status,
      },
    };
  }

  public readonly restaurantRepo: RestaurantRepository = {
    findBySlug: async (slug: string) => {
      for (const r of this.restaurants.values()) {
        if (r.slug === slug) return r;
      }
      return null;
    },

    createTransactional: async (
      params: TransactionalCreateParams,
    ): Promise<TransactionalCreateIds> => {
      for (const r of this.restaurants.values()) {
        if (r.slug === params.slug) {
          throw new ConflictError("A restaurant with this slug already exists.");
        }
      }

      const nowIso = new Date().toISOString();
      const restaurantId = randomUUID();
      const branchId = randomUUID();
      const invitationId = randomUUID();

      const restaurant: RestaurantRecord = {
        id: restaurantId,
        name: params.name,
        slug: params.slug,
        email: params.email,
        phone: params.phone || null,
        address: params.address || null,
        status: "active",
        createdBy: params.actorId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const branch: BranchRecord = {
        id: branchId,
        restaurantId,
        name: params.branchName,
        address: params.branchAddress || null,
        latitude: params.latitude,
        longitude: params.longitude,
        geofenceRadiusM: params.geofenceRadiusM,
        timezone: params.timezone,
        status: "active",
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const invitation: StoredInvitation = {
        id: invitationId,
        restaurantId,
        email: params.ownerEmail.toLowerCase(),
        role: "owner",
        tokenHash: params.tokenHash,
        status: "pending",
        expiresAt: params.expiresAt,
        createdBy: params.actorId,
        createdAt: nowIso,
        acceptedAt: null,
        revokedAt: null,
      };

      this.restaurants.set(restaurantId, restaurant);
      this.branches.set(branchId, branch);
      this.invitations.set(invitationId, invitation);
      this.recordAudit({
        restaurantId,
        actorId: params.actorId,
        action: "restaurant.created",
        entityType: "restaurant",
        entityId: restaurantId,
        metadata: { initial_branch_id: branchId, owner_invitation_id: invitationId },
      });

      return { restaurantId, branchId, invitationId };
    },

    listRestaurants: async (filter): Promise<RestaurantListItem[]> => {
      const items: RestaurantListItem[] = [];
      for (const r of this.restaurants.values()) {
        if (filter.status && filter.status !== "all" && r.status !== filter.status) {
          continue;
        }
        if (filter.search) {
          const q = filter.search.toLowerCase();
          if (
            !r.name.toLowerCase().includes(q) &&
            !r.slug.toLowerCase().includes(q) &&
            !r.email.toLowerCase().includes(q)
          ) {
            continue;
          }
        }
        const branchCount = Array.from(this.branches.values()).filter(
          (b) => b.restaurantId === r.id,
        ).length;
        const activeOwner = this.memberships.find(
          (m) => m.restaurantId === r.id && m.role === "owner" && m.status === "active",
        );
        const pendingOwner = Array.from(this.invitations.values()).find(
          (inv) => inv.restaurantId === r.id && inv.role === "owner" && inv.status === "pending",
        );
        items.push({
          ...r,
          branchCount,
          ownerSummary: {
            hasActiveOwner: Boolean(activeOwner),
            ownerName: activeOwner
              ? (this.usersById.get(activeOwner.userId)?.fullName ?? "Owner")
              : null,
            pendingOwnerEmail: pendingOwner?.email ?? null,
          },
        });
      }
      return items;
    },

    findDetailById: async (restaurantId: string): Promise<RestaurantDetail | null> => {
      const r = this.restaurants.get(restaurantId);
      if (!r) return null;
      return {
        restaurant: r,
        branches: Array.from(this.branches.values()).filter((b) => b.restaurantId === restaurantId),
        members: this.memberships
          .filter((m) => m.restaurantId === restaurantId)
          .map((m) => {
            const u = this.usersById.get(m.userId);
            return {
              id: m.id,
              userId: m.userId,
              role: m.role,
              status: m.status,
              fullName: u?.fullName ?? "Member",
              phone: u?.phone ?? null,
              createdAt: m.createdAt,
            };
          }),
        invitations: Array.from(this.invitations.values())
          .filter((i) => i.restaurantId === restaurantId)
          .map((i) => ({
            id: i.id,
            email: i.email,
            role: i.role,
            status: i.status,
            expiresAt: i.expiresAt,
            createdAt: i.createdAt,
            acceptedAt: i.acceptedAt,
            revokedAt: i.revokedAt,
          })),
        activityHistory: this.auditLogs
          .filter((a) => a.restaurantId === restaurantId)
          .map((a) => ({
            ...a,
            actorName: a.actorId ? (this.usersById.get(a.actorId)?.fullName ?? null) : null,
          })),
      };
    },

    updateStatus: async (actorId: string, restaurantId: string, status: RestaurantStatus) => {
      const r = this.restaurants.get(restaurantId);
      if (!r) throw new NotFoundError("Restaurant not found.");
      r.status = status;
      r.updatedAt = new Date().toISOString();
      this.recordAudit({
        restaurantId,
        actorId,
        action: "restaurant.status_updated",
        entityType: "restaurant",
        entityId: restaurantId,
        metadata: { status },
      });
    },
  };

  public readonly branchRepo: BranchRepository = {
    listByRestaurant: async (restaurantId: string) =>
      Array.from(this.branches.values()).filter((b) => b.restaurantId === restaurantId),

    findById: async (branchId: string) => this.branches.get(branchId) ?? null,

    create: async (input, actor) => {
      const nowIso = new Date().toISOString();
      const branch: BranchRecord = {
        id: randomUUID(),
        restaurantId: input.restaurantId,
        name: input.name,
        address: input.address || null,
        latitude: input.latitude,
        longitude: input.longitude,
        geofenceRadiusM: input.geofenceRadiusM,
        timezone: input.timezone,
        status: "active",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.branches.set(branch.id, branch);
      this.recordAudit({
        restaurantId: branch.restaurantId,
        actorId: actor.userId,
        action: "branch.created",
        entityType: "branch",
        entityId: branch.id,
        metadata: { name: branch.name, status: branch.status },
      });
      return branch;
    },

    update: async (input, actor) => {
      const existing = this.branches.get(input.branchId);
      if (!existing) throw new NotFoundError("Branch not found.");
      const updated: BranchRecord = {
        ...existing,
        name: input.name,
        address: input.address || null,
        latitude: input.latitude,
        longitude: input.longitude,
        geofenceRadiusM: input.geofenceRadiusM,
        timezone: input.timezone,
        status: input.status,
        updatedAt: new Date().toISOString(),
      };
      this.branches.set(updated.id, updated);
      this.recordAudit({
        restaurantId: updated.restaurantId,
        actorId: actor.userId,
        action: "branch.updated",
        entityType: "branch",
        entityId: updated.id,
        metadata: { name: updated.name, status: updated.status },
      });
      return updated;
    },

    deactivate: async (branchId, actor) => {
      const existing = this.branches.get(branchId);
      if (!existing) throw new NotFoundError("Branch not found.");
      const updated: BranchRecord = {
        ...existing,
        status: "inactive",
        updatedAt: new Date().toISOString(),
      };
      this.branches.set(updated.id, updated);
      this.recordAudit({
        restaurantId: updated.restaurantId,
        actorId: actor.userId,
        action: "branch.updated",
        entityType: "branch",
        entityId: updated.id,
        metadata: { name: updated.name, status: "inactive" },
      });
      return updated;
    },
  };

  private toInvitationRecord(inv: StoredInvitation): InvitationRecord | null {
    const r = this.restaurants.get(inv.restaurantId);
    if (!r) return null;
    return {
      id: inv.id,
      restaurantId: inv.restaurantId,
      email: inv.email,
      role: inv.role,
      status: inv.status,
      expiresAt: inv.expiresAt,
      createdBy: inv.createdBy,
      createdAt: inv.createdAt,
      acceptedAt: inv.acceptedAt,
      revokedAt: inv.revokedAt,
      restaurant: {
        id: r.id,
        name: r.name,
        slug: r.slug,
        status: r.status,
      },
    };
  }

  public readonly invitationRepo: InvitationRepository = {
    findByTokenHash: async (tokenHash: string) => {
      for (const inv of this.invitations.values()) {
        if (inv.tokenHash === tokenHash) {
          return this.toInvitationRecord(inv);
        }
      }
      return null;
    },

    findById: async (invitationId: string) => {
      const inv = this.invitations.get(invitationId);
      return inv ? this.toInvitationRecord(inv) : null;
    },

    listByRestaurant: async (restaurantId: string) => {
      const list: InvitationRecord[] = [];
      for (const inv of this.invitations.values()) {
        if (inv.restaurantId === restaurantId) {
          const rec = this.toInvitationRecord(inv);
          if (rec) list.push(rec);
        }
      }
      return list;
    },

    markExpired: async (invitationId: string) => {
      const inv = this.invitations.get(invitationId);
      if (inv && inv.status === "pending") {
        inv.status = "expired";
      }
    },

    createOwnerInvitation: async (params) => {
      const r = this.restaurants.get(params.restaurantId);
      if (!r) throw new NotFoundError("Restaurant not found.");
      for (const existing of this.invitations.values()) {
        if (
          existing.restaurantId === params.restaurantId &&
          existing.email === params.email.toLowerCase() &&
          existing.role === "owner" &&
          existing.status === "pending"
        ) {
          throw new ConflictError("A pending owner invitation already exists for this email.");
        }
      }
      const id = randomUUID();
      this.invitations.set(id, {
        id,
        restaurantId: params.restaurantId,
        email: params.email.toLowerCase(),
        role: "owner",
        tokenHash: params.tokenHash,
        status: "pending",
        expiresAt: params.expiresAt,
        createdBy: params.actorId,
        createdAt: new Date().toISOString(),
        acceptedAt: null,
        revokedAt: null,
      });
      this.recordAudit({
        restaurantId: params.restaurantId,
        actorId: params.actorId,
        action: "invitation.created",
        entityType: "invitation",
        entityId: id,
        metadata: { role: "owner", email: params.email.toLowerCase() },
      });
      return { invitationId: id, restaurantName: r.name };
    },

    createManagerInvitation: async (params) => {
      const r = this.restaurants.get(params.restaurantId);
      if (!r) throw new NotFoundError("Restaurant not found.");
      for (const existing of this.invitations.values()) {
        if (
          existing.restaurantId === params.restaurantId &&
          existing.email === params.email.toLowerCase() &&
          existing.role === "manager" &&
          existing.status === "pending"
        ) {
          throw new ConflictError("A pending manager invitation already exists for this email.");
        }
      }
      const id = randomUUID();
      this.invitations.set(id, {
        id,
        restaurantId: params.restaurantId,
        email: params.email.toLowerCase(),
        role: "manager",
        tokenHash: params.tokenHash,
        status: "pending",
        expiresAt: params.expiresAt,
        createdBy: params.actorId,
        createdAt: new Date().toISOString(),
        acceptedAt: null,
        revokedAt: null,
      });
      this.recordAudit({
        restaurantId: params.restaurantId,
        actorId: params.actorId,
        action: "invitation.created",
        entityType: "invitation",
        entityId: id,
        metadata: { role: "manager", email: params.email.toLowerCase() },
      });
      return { invitationId: id, restaurantName: r.name };
    },

    revoke: async (actorId: string, invitationId: string) => {
      const inv = this.invitations.get(invitationId);
      if (!inv || inv.status !== "pending") {
        throw new ValidationError("Invitation not found or no longer pending.");
      }
      inv.status = "revoked";
      inv.revokedAt = new Date().toISOString();
      this.recordAudit({
        restaurantId: inv.restaurantId,
        actorId,
        action: "invitation.revoked",
        entityType: "invitation",
        entityId: inv.id,
        metadata: {},
      });
    },

    acceptAtomic: async (params): Promise<AcceptInvitationResult> => {
      let matched: StoredInvitation | undefined;
      for (const inv of this.invitations.values()) {
        if (inv.tokenHash === params.tokenHash) {
          matched = inv;
          break;
        }
      }
      if (!matched || matched.status !== "pending") {
        throw new ConflictError("Invitation is invalid, revoked, or already used.");
      }
      if (matched.email.toLowerCase() !== params.userEmail.toLowerCase()) {
        throw new ValidationError("Sign in with the invited email address.");
      }
      const duplicateMember = this.memberships.find(
        (m) => m.restaurantId === matched.restaurantId && m.userId === params.userId,
      );
      if (duplicateMember) {
        throw new ConflictError("User is already a member of this restaurant.");
      }

      matched.status = "accepted";
      matched.acceptedAt = new Date().toISOString();
      this.memberships.push({
        id: randomUUID(),
        restaurantId: matched.restaurantId,
        userId: params.userId,
        role: matched.role,
        status: "active",
        createdAt: new Date().toISOString(),
      });
      this.recordAudit({
        restaurantId: matched.restaurantId,
        actorId: params.userId,
        action: "invitation.accepted",
        entityType: "invitation",
        entityId: matched.id,
        metadata: { role: matched.role },
      });

      return {
        restaurantId: matched.restaurantId,
        role: matched.role,
      };
    },

    createConfirmedUserForInvite: async (params) => {
      for (const u of this.usersById.values()) {
        if (u.email === params.email.toLowerCase()) {
          throw new ConflictError("An account already exists for this email address.");
        }
      }
      const created = this.registerUser({
        email: params.email,
        fullName: params.fullName,
        phone: params.phone,
        emailConfirmed: true,
      });
      return { userId: created.user.id };
    },
  };
}
