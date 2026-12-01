import type { PhotoDraft } from "@/domain/photo";

// Phone photos are huge (several MB each). Before storing one, it is shrunk to a
// size that still looks good on a phone, plus a small copy for grids.
const FULL_MAX = 1600;
const THUMB_MAX = 400;
const JPEG_QUALITY = 0.85;

/** Reads a picked or taken photo and shrinks it. Throws if the file is not an image the browser can read. */
export async function preparePhoto(file: File): Promise<PhotoDraft> {
  const image = await loadImage(file);
  try {
    const [full, thumb] = await Promise.all([shrink(image, FULL_MAX), shrink(image, THUMB_MAX)]);
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height };
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

/** An <img> with the file decoded. The browser turns the photo the right way up from its EXIF data. */
function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => {
      URL.revokeObjectURL(image.src);
      reject(new Error("Not an image the browser can read: " + file.name));
    };
    image.src = URL.createObjectURL(file);
  });
}

/** The image as a JPEG no wider or taller than `max`. */
async function shrink(image: HTMLImageElement, max: number): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cannot draw images on this browser");
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
  if (!blob) throw new Error("Could not encode the photo");
  return { blob, width, height };
}
