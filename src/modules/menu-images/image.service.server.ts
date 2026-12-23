import { randomUUID } from "node:crypto";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError, ValidationError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_MENU_IMAGE_BYTES,
  MENU_IMAGE_BUCKET,
  type AllowedImageMimeType,
  type UploadedMenuImage,
} from "./image.types";

const restaurantIdSchema = z.string().uuid("Invalid restaurant ID.");
const scopeSchema = z.enum(["items", "categories", "logos"]).default("items");

export interface MenuImageStorageAdapter {
  upload(
    storagePath: string,
    bytes: Uint8Array,
    contentType: AllowedImageMimeType,
  ): Promise<{ publicUrl: string }>;
  remove(storagePath: string): Promise<void>;
}

export const supabaseMenuImageStorage: MenuImageStorageAdapter = {
  async upload(storagePath, bytes, contentType) {
    const { error } = await supabaseAdmin.storage
      .from(MENU_IMAGE_BUCKET)
      .upload(storagePath, bytes, {
        contentType,
        upsert: false,
        cacheControl: "3600",
      });
    if (error) throw error;
    const { data } = supabaseAdmin.storage.from(MENU_IMAGE_BUCKET).getPublicUrl(storagePath);
    return { publicUrl: data.publicUrl };
  },

  async remove(storagePath) {
    const { error } = await supabaseAdmin.storage.from(MENU_IMAGE_BUCKET).remove([storagePath]);
    if (error) throw error;
  },
};

/**
 * Inspects file magic bytes to verify actual image format rather than trusting client-declared MIME type alone.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMimeType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function extractStoragePathFromPublicUrl(urlOrPath: string): string | null {
  const trimmed = urlOrPath.trim();
  if (!trimmed) return null;
  const marker = `/storage/v1/object/public/${MENU_IMAGE_BUCKET}/`;
  const idx = trimmed.indexOf(marker);
  if (idx >= 0) {
    return decodeURIComponent(trimmed.slice(idx + marker.length));
  }
  if (/^[0-9a-f-]{36}\/(items|categories)\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function validateImageUploadPayload(input: {
  bytes: Uint8Array;
  declaredMimeType: string;
}): AllowedImageMimeType {
  if (input.bytes.byteLength === 0) {
    throw new ValidationError("Image file is empty.");
  }
  if (input.bytes.byteLength > MAX_MENU_IMAGE_BYTES) {
    throw new ValidationError("Image exceeds the 5 MB maximum upload size.");
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(input.declaredMimeType as AllowedImageMimeType)) {
    throw new ValidationError("Only JPEG, PNG, and WebP images are supported.");
  }

  const detected = detectImageMimeFromBytes(input.bytes);
  if (!detected || detected !== input.declaredMimeType) {
    throw new ValidationError("File content does not match a valid JPEG, PNG, or WebP image.");
  }
  return detected;
}

export interface MenuImageServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  storage?: MenuImageStorageAdapter | undefined;
}

export async function uploadMenuImage(
  request: Request | null | undefined,
  input: {
    restaurantId: string;
    scope?: "items" | "categories" | "logos" | undefined;
    bytes: Uint8Array;
    declaredMimeType: string;
    replaceImageUrl?: string | null | undefined;
  },
  deps: MenuImageServiceDeps = {},
): Promise<UploadedMenuImage> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const storage = deps.storage ?? supabaseMenuImageStorage;

  const { user } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({ bucket: "menu:image-upload", key: user.id, limit: 25, windowMs: 60_000 });

  const restaurantId = restaurantIdSchema.parse(input.restaurantId);
  const scope = scopeSchema.parse(input.scope ?? "items");

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  const mimeType = validateImageUploadPayload({
    bytes: input.bytes,
    declaredMimeType: input.declaredMimeType,
  });

  const ext = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/png" ? "png" : "webp";
  // Strictly scope object path inside {restaurantId}/ namespace with cryptographically unique UUID
  const storagePath = `${restaurantId}/${scope}/${randomUUID()}.${ext}`;
  const { publicUrl } = await storage.upload(storagePath, input.bytes, mimeType);

  if (input.replaceImageUrl) {
    const oldPath = extractStoragePathFromPublicUrl(input.replaceImageUrl);
    if (oldPath && oldPath.startsWith(`${restaurantId}/`)) {
      try {
        await storage.remove(oldPath);
      } catch {
        // Best-effort cleanup of replaced image
      }
    }
  }

  return {
    storagePath,
    publicUrl,
    mimeType,
    sizeBytes: input.bytes.byteLength,
  };
}

export async function deleteMenuImage(
  request: Request | null | undefined,
  input: { restaurantId: string; imageUrlOrPath: string },
  deps: MenuImageServiceDeps = {},
): Promise<{ deleted: true; storagePath: string }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const storage = deps.storage ?? supabaseMenuImageStorage;

  const { user } = await requireCurrentUser(request, authRepo);
  const restaurantId = restaurantIdSchema.parse(input.restaurantId);

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  const storagePath = extractStoragePathFromPublicUrl(input.imageUrlOrPath);
  if (!storagePath) {
    throw new ValidationError("Invalid menu image path or URL.");
  }

  // Strictly enforce tenant storage namespace ownership
  if (!storagePath.startsWith(`${restaurantId}/`)) {
    throw new AuthorizationError("You cannot delete images belonging to another restaurant.");
  }

  await storage.remove(storagePath);
  return { deleted: true, storagePath };
}
