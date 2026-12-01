import templateImage from "@/app/sertifikat/templates/sertifikat.png";
import type { UserCertificate } from "@/../utils/certifications";
import { COMPLETION_CERT_CODE } from "@/../utils/certificate-constants";

const TEMPLATE_SRC = templateImage.src;

// Sama dengan body di globals.css. Tidak memuat font eksternal.
const FONT_FAMILY = "Arial, Helvetica, sans-serif";

/* Semua angka di LAYOUT adalah piksel pada template selebar TEMPLATE_REF_WIDTH.
   2000 px = lebar asli sertifikat.png (ukuran file 2000 x 1414 px), jadi untuk
   template ini faktor skala = 1. Jika nanti template diganti dengan resolusi
   lain (mis. 4000 px), semua angka otomatis ikut diskalakan. Jika desainnya
   berubah, hanya angka `y` dan `maxWidth` yang perlu disesuaikan.

   Cara membaca satu slot teks:
   - y         : titik TENGAH teks (textBaseline = "middle"), dihitung dari tepi
                 atas gambar. Nilainya diukur manual dari template.
   - maxWidth  : lebar maksimum area teks. Teks lebih lebar dari ini akan dikecilkan.
   - fontSize  : ukuran font awal. Dikecilkan bertahap sampai muat, tidak lebih
                 kecil dari minFontSize (jika masih terlalu lebar, teks melebar
                 melewati maxWidth).
   Posisi horizontal selalu di tengah gambar. */
const TEMPLATE_REF_WIDTH = 2000;

type TextSlot = {
  y: number;
  maxWidth: number;
  fontSize: number;
  minFontSize: number;
  color: string;
  weight: number;
};

const LAYOUT = {
  name: { y: 610, maxWidth: 1300, fontSize: 110, minFontSize: 50, color: "#8B5A2B", weight: 700 },
  title: { y: 858, maxWidth: 1500, fontSize: 46, minFontSize: 28, color: "#111111", weight: 400 },
  date: { y: 1085, maxWidth: 1200, fontSize: 34, minFontSize: 24, color: "#5A4630", weight: 400 },
} satisfies Record<string, TextSlot>;

function formatIssuedDate(iso: string): string {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Template sertifikat tidak ditemukan."));
    img.src = src;
  });
}

// Menulis teks di tengah (centerX), mengecilkan font sampai muat dalam slot.maxWidth.
function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  slot: TextSlot,
  scale: number
) {
  const maxWidth = slot.maxWidth * scale;
  const minSize = slot.minFontSize * scale;
  const step = 2 * scale;
  let size = slot.fontSize * scale;

  const applyFont = () => {
    ctx.font = `${slot.weight} ${size}px ${FONT_FAMILY}`;
  };

  applyFont();
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size = Math.max(minSize, size - step);
    applyFont();
  }

  ctx.fillStyle = slot.color;
  ctx.fillText(text, centerX, slot.y * scale);
}

export async function renderCertificate(
  canvas: HTMLCanvasElement,
  cert: UserCertificate,
  name: string
) {
  const img = await loadImage(TEMPLATE_SRC);

  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const scale = img.naturalWidth / TEMPLATE_REF_WIDTH;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia.");

  ctx.drawImage(img, 0, 0);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const centerX = canvas.width / 2;

  drawFittedText(ctx, name, centerX, LAYOUT.name, scale);
  const titleText =
    cert.code === COMPLETION_CERT_CODE ? cert.title : `Kategori ${cert.code}: ${cert.title}`;
  drawFittedText(ctx, titleText, centerX, LAYOUT.title, scale);
  drawFittedText(ctx, `Diterbitkan pada ${formatIssuedDate(cert.issued_at)}`, centerX, LAYOUT.date, scale);
}

function toFileSafe(text: string): string {
  return text.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
}

export async function downloadCertificate(cert: UserCertificate, name: string) {
  const canvas = document.createElement("canvas");
  await renderCertificate(canvas, cert, name);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal membuat file gambar."))),
      "image/png"
    )
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `sertifikat-${toFileSafe(cert.code)}-${toFileSafe(name)}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}