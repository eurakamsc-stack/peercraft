import { MAX_FILE } from "./parts";

/** Shrink an image file to a JPEG data URL that fits in an entry (max side `max` px). */
export async function imageToDataUrl(file: File, max = 900): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      const d = c.toDataURL("image/jpeg", q);
      if (d.length < 380_000) return d;
    }
    throw new Error("Image is too large");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export { MAX_FILE };

export async function readFile(file: File) {
  if (file.size > MAX_FILE) throw new Error("File is larger than 20 MB");
  return { file_name: file.name, mime: file.type || "application/octet-stream", data: new Uint8Array(await file.arrayBuffer()) };
}

export function saveBytes(name: string, mime: string, data: Uint8Array) {
  const blob = new Blob([data as BlobPart], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const fmtSize = (n: number) => (n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
export const short = (s: string) => (s.length > 14 ? s.slice(0, 8) + "…" + s.slice(-4) : s);
