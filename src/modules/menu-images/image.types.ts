export const MENU_IMAGE_BUCKET = "menu-images";
export const MAX_MENU_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface UploadedMenuImage {
  storagePath: string;
  publicUrl: string;
  mimeType: AllowedImageMimeType;
  sizeBytes: number;
}
