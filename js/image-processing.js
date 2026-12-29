import {
  ALLOWED_IMAGE_TYPES,
  IMAGE_HARD_MAX_BYTES,
  IMAGE_MAX_EDGE,
  IMAGE_TARGET_BYTES,
} from "./utils.js";

const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const MIN_QUALITY = 0.55;
const START_QUALITY = 0.85;
const MIN_EDGE = 640;
const MAX_ITERATIONS = 18;

const REJECTED_TYPES = new Set([
  "image/svg+xml",
  "image/svg",
  "text/html",
  "application/xhtml+xml",
]);

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("The browser could not encode the photograph."));
          return;
        }
        resolve(blob);
      },
      type,
      quality
    );
  });
}

async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Fall through to HTMLImageElement decoding.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () =>
        reject(
          new Error(
            "This photograph could not be decoded. Convert it to JPEG or PNG and try again."
          )
        );
      img.src = objectUrl;
    });
    return image;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function sourceSize(source) {
  return {
    width: source.width || source.naturalWidth,
    height: source.height || source.naturalHeight,
  };
}

function fitWithin(width, height, maxEdge) {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function drawToCanvas(source, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

async function encodeCanvas(canvas, quality) {
  let blob = await canvasToBlob(canvas, "image/webp", quality);
  if (blob.type !== "image/webp") {
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
  }
  if (blob.type !== "image/webp" && blob.type !== "image/jpeg") {
    blob = await canvasToBlob(canvas, "image/png");
  }
  return blob;
}

function looksLikeSvg(file) {
  const name = (file.name || "").toLowerCase();
  return (
    REJECTED_TYPES.has(file.type) ||
    name.endsWith(".svg") ||
    name.endsWith(".svgz")
  );
}

export async function processImageFile(file, onProgress) {
  if (!file) {
    throw new Error("No photograph was selected.");
  }
  if (looksLikeSvg(file)) {
    throw new Error("SVG and other executable image formats are not allowed.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("This photograph is larger than 25 MB. Choose a smaller file.");
  }

  onProgress?.("Decoding photograph…");
  let source;
  try {
    source = await decodeImage(file);
  } catch (error) {
    throw new Error(
      error.message ||
        "This photograph could not be decoded. Convert it to JPEG or PNG and try again."
    );
  }

  const original = sourceSize(source);
  if (!original.width || !original.height) {
    source.close?.();
    throw new Error("This photograph is malformed and cannot be used.");
  }
  if (original.width * original.height > MAX_PIXELS) {
    source.close?.();
    throw new Error("This photograph is too large to process safely in the browser.");
  }

  let edge = IMAGE_MAX_EDGE;
  let quality = START_QUALITY;
  let best = null;
  let iterations = 0;

  try {
    while (iterations < MAX_ITERATIONS) {
      iterations += 1;
      const size = fitWithin(original.width, original.height, edge);
      onProgress?.(
        `Compressing photograph to ${size.width} × ${size.height} pixels…`
      );
      const canvas = drawToCanvas(source, size.width, size.height);
      const blob = await encodeCanvas(canvas, quality);
      const candidate = {
        blob,
        mimeType: blob.type,
        width: size.width,
        height: size.height,
        size: blob.size,
        originalSize: file.size,
      };

      if (!best || candidate.size < best.size) {
        best = candidate;
      }

      if (blob.size <= IMAGE_TARGET_BYTES) {
        return candidate;
      }

      if (quality > MIN_QUALITY) {
        quality = Math.max(MIN_QUALITY, Number((quality - 0.08).toFixed(2)));
        continue;
      }

      const nextEdge = Math.round(edge * 0.85);
      if (nextEdge >= MIN_EDGE && nextEdge < edge) {
        edge = nextEdge;
        quality = START_QUALITY;
        continue;
      }

      break;
    }
  } finally {
    source.close?.();
  }

  if (!best) {
    throw new Error("The photograph could not be processed.");
  }
  if (!ALLOWED_IMAGE_TYPES.includes(best.mimeType) && best.mimeType !== "image/png") {
    throw new Error("The browser produced an unsupported image format.");
  }
  if (best.size > IMAGE_HARD_MAX_BYTES) {
    throw new Error(
      "This photograph could not be compressed below 500 KiB without unacceptable quality loss."
    );
  }
  return best;
}

export function revokeUrl(url) {
  if (url) {
    URL.revokeObjectURL(url);
  }
}
