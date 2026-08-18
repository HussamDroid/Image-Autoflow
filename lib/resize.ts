import sharp from "sharp";

/**
 * Exports the final image at exactly 1080x1920 (vertical e-commerce format),
 * cropping to cover so the product is never squeezed or letterboxed.
 */
export async function exportVertical(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .resize(1080, 1920, { fit: "cover", position: "attention" })
    .png({ quality: 95 })
    .toBuffer();
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
export const ACCEPTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
