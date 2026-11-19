"use client";

import { useMemo } from "react";
import SimulationShell, { VizFrame } from "../SimulationShell";
import { dots } from "../format";
import { ACCENT, GREEN, RED, alpha, stagger } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";
import { DangerBadge } from "../../../../ui";

type VizKind = "window" | "predict" | "blind" | "lfsr" | "cycle" | "rows" | "race" | "blocks";
type Payload = BasePayload & { viz?: VizKind };
type Gen =
  | { kind: "lfsr"; bits: number; taps: number[]; seed: string }
  | { kind: "hash"; bits?: number };
type Tape = { seen: string[]; got: string };
type Result = BaseResult & {
  stoppedAt?: string | null;
  claimed?: number;
  remaining?: number;
  rate?: number;
  metric?: string;
  tape?: Tape;
  viz?: { lane?: string; mode?: string };
};
type Variant = {
  id: string;
  tag: Tag;
  label: string;
  code: string;
  explanation: string;
  gen?: Gen;
  results: Record<string, Result | undefined>;
};

const DEFAULT_LABELS = {
  list: "Skenario",
  listHint: "(ketuk untuk detail)",
  detail: "Latar skenario",
  allSafe: "Semua {total} skenario berakhir aman",
  someBad: "{n} dari {total} skenario berujung bahaya",
  legendBad: "berujung bahaya",
  legendGood: "aman / tidak berdampak",
  missing: "Hasil untuk skenario ini belum tersedia di implementasi ini.",
  spaceTitle: "Ruang tebakan",
  spaceHint: "ketuk skenario lain untuk mengganti",
  claimedLabel: "Tampak di atas kertas",
  remainingLabel: "Yang harus dicoba penyerang",
  noGuessNeeded: "Tidak perlu menebak. Nilainya langsung dihitung atau dicocokkan.",
  noSpace: "Skenario ini tidak diukur lewat ruang tebakan.",
  vizTitle: "Cara kerja serangan",
  vizHint: "ketuk skenario lain untuk mengganti",
  seenLabel: "Yang didapat penyerang",
  gotLabel: "Yang berhasil dilakukan penyerang",
  noTape: "Skenario ini tidak meninggalkan jejak yang bisa diamati.",
  assumption:
    "Angka dan nilai pada visualisasi ini ilustrasi untuk belajar, bukan hasil serangan nyata. Kecepatan tebakan diasumsikan {rate} per detik.",
};
type Labels = Partial<typeof DEFAULT_LABELS>;

export type EntropyConfig = {
  payloads: Payload[];
  variants: Variant[];
  tour?: TourStep[];
  rules?: Rule[];
  labels?: Labels;
  maxBits?: number;
  rate?: number;
};

function fmtRate(r: number): string {
  if (r >= 1e12) return `${dots(r / 1e12)} triliun`;
  if (r >= 1e9) return `${dots(r / 1e9)} miliar`;
  if (r >= 1e6) return `${dots(r / 1e6)} juta`;
  return dots(r);
}

function fmtSpace(bits: number): string {
  if (bits <= 40) return `${dots(Math.pow(2, bits))} kemungkinan (2^${bits})`;
  return `2^${bits} kemungkinan`;
}

function fmtTime(s: number): string {
  if (s < 0.001) return "kurang dari 1 milidetik";
  if (s < 1) return `${Math.round(s * 1000)} milidetik`;
  if (s < 60) return `${s < 10 ? s.toFixed(1).replace(".", ",") : Math.round(s)} detik`;
  if (s < 3600) return `${Math.round(s / 60)} menit`;
  if (s < 86400) return `${Math.round(s / 3600)} jam`;
  if (s < 86400 * 365) return `${Math.round(s / 86400)} hari`;
  const y = s / (86400 * 365);
  if (y < 1e6) return `${dots(y)} tahun`;
  if (y < 1.38e10) return `${dots(y / 1e6)} juta tahun`;
  return "jauh melampaui umur alam semesta";
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hexOf(r: () => number, len: number): string {
  let s = "";
  for (let i = 0; i < len; i++) s += Math.floor(r() * 16).toString(16);
  return s;
}

function BarRow({
  label,
  valueText,
  widthPct,
  color,
  order = 0,
}: {
  label: string;
  valueText: string;
  widthPct: number;
  color: string;
  order?: number;
}) {
  return (
    <div className="fx-in" style={stagger(order)}>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-mono text-fg">{valueText}</span>
      </div>
      <div className="h-3 overflow-hidden rounded bg-bg">
        <div className="h-full rounded" style={{ width: `${widthPct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function SpacePanel({
  result,
  payload,
  maxBits,
  defaultRate,
  animKey,
  L,
}: {
  result: Result | undefined;
  payload: Payload;
  maxBits: number;
  defaultRate: number;
  animKey: string;
  L: Required<Labels>;
}) {
  const rem = result?.remaining;
  const claimed = result?.claimed;
  const rate = result?.rate ?? defaultRate;
  const bad = result ? result.outcome !== "neutralized" : false;
  const color = bad ? RED : GREEN;
  const pct = (b: number) => Math.min(100, Math.max(1.5, (b / maxBits) * 100));

  let summary = "";
  if (rem !== undefined) {
    summary =
      rem <= 0
        ? L.noGuessNeeded
        : `${fmtSpace(rem)}. Waktu yang dibutuhkan: ${fmtTime(Math.pow(2, rem) / rate)} pada ${fmtRate(rate)} tebakan per detik.`;
  }

  return (
    <div className="flex h-full flex-col rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted">
        <span className="font-medium text-fg">{L.spaceTitle}</span>
        <DangerBadge>{payload.id.toUpperCase()}</DangerBadge>
        <span>{L.spaceHint}</span>
      </div>

      <div key={animKey} className="flex flex-1 flex-col justify-center gap-4 p-4">
        {!result ? (
          <p className="text-sm text-muted">{L.missing}</p>
        ) : rem === undefined ? (
          <p className="text-sm leading-relaxed text-fg-soft">{result.metric ?? L.noSpace}</p>
        ) : (
          <>
            <div className="space-y-3">
              {claimed !== undefined && (
                <BarRow
                  label={L.claimedLabel}
                  valueText={`${claimed} bit`}
                  widthPct={pct(claimed)}
                  color="var(--color-muted)"
                />
              )}
              <BarRow
                label={L.remainingLabel}
                valueText={`${rem} bit`}
                widthPct={pct(rem)}
                color={color}
                order={1}
              />
              <div className="flex justify-between text-[10px] text-muted" aria-hidden="true">
                <span>0 bit</span>
                <span>{maxBits} bit</span>
              </div>
            </div>
            <p
              className="fx-in border-t border-line pt-3 text-sm leading-relaxed text-fg-soft"
              style={stagger(2)}
            >
              {summary}
            </p>
          </>
        )}
        <p className="text-[11px] leading-relaxed text-muted">
          {L.assumption.replace("{rate}", fmtRate(defaultRate))}
        </p>
      </div>
    </div>
  );
}

type VizProps = {
  variant: Variant;
  payload: Payload;
  result: Result | undefined;
  animKey: string;
  L: Required<Labels>;
};

const CAPTION = "text-sm leading-relaxed";
const SMALL = "text-xs text-muted";

/* Semua visualisasi di bawah menampilkan keadaan akhir (hasil simulasi sudah selesai).
   Bagian-bagiannya muncul berurutan lewat .fx-in + stagger(); tidak ada timer atau state animasi. */

const GRID = 120;

function SeedWindow({ variant, payload, result }: VizProps) {
  const rem = result?.remaining ?? 0;
  const claimed = result?.claimed;
  const bad = result ? result.outcome !== "neutralized" : false;
  const shrunk = claimed !== undefined && rem < claimed;
  // k = lebar jendela yang benar-benar harus dicoba.
  const k =
    rem <= 0
      ? 1
      : shrunk
        ? Math.max(2, Math.min(GRID, Math.round((GRID * rem) / (claimed as number))))
        : GRID;
  const target = bad ? (k === 1 ? 0 : hashStr(variant.id + payload.id) % k) : -1;
  // Penyapu berhenti di nilai yang benar (rentan), atau tak pernah sampai (aman).
  const cursor = bad ? target : Math.min(k - 1, 30);

  let status: string;
  if (bad && rem <= 0) status = "Tidak ada yang perlu dicoba. Nilainya langsung dihitung atau dicocokkan.";
  else if (bad) status = "Hanya jendela kecil ini yang perlu dicoba, lalu nilainya ketemu.";
  else status = "Ruang tebakan tetap terlalu luas. Tebakan tidak pernah sampai ke nilai yang benar.";

  return (
    <div className="space-y-3">
      <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(12, minmax(0, 1fr))" }} aria-hidden="true">
        {Array.from({ length: GRID }, (_, i) => {
          const inWin = i < k;
          const isHit = bad && i === target;
          const isCursor = !bad && i === cursor;
          const swept = i < cursor && inWin;
          let bg = "var(--color-line)";
          if (inWin) bg = alpha(ACCENT, 25);
          if (swept) bg = alpha("var(--color-muted)", 50);
          if (isCursor) bg = ACCENT;
          if (isHit) bg = RED;
          return (
            <span
              key={i}
              className="fx-in aspect-square rounded-sm"
              style={{
                backgroundColor: bg,
                opacity: inWin ? 1 : 0.12,
                transform: !inWin ? "scale(0.6)" : isHit ? "scale(1.25)" : "scale(1)",
                ...stagger(i, 5),
              }}
            />
          );
        })}
      </div>
      <p className={`${CAPTION} fx-in text-fg-soft`} style={stagger(GRID, 5)}>
        {status}
      </p>
    </div>
  );
}

const TOKEN_ROWS = 7;

function TokenStream({ variant, payload, result, mode }: VizProps & { mode: "predict" | "blind" }) {
  const bad = result ? result.outcome !== "neutralized" : false;
  const observe = mode === "blind" ? 0 : 3; // jumlah token pertama yang hanya diamati
  const rows = useMemo(() => {
    const r = rng(hashStr(variant.id + payload.id));
    return Array.from({ length: TOKEN_ROWS }, () => ({ victim: hexOf(r, 12), other: hexOf(r, 12) }));
  }, [variant.id, payload.id]);

  const status =
    mode === "predict" && bad
      ? "Tebakan cocok terus. Ini bukan kebetulan, penyerang sudah tahu cara token berikutnya dibuat."
      : "Tebakan tidak pernah cocok.";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[1fr_1fr_auto] gap-x-3 gap-y-1.5 font-mono text-xs">
        <span className={`${SMALL} font-sans`}>Token yang dibuat sistem</span>
        <span className={`${SMALL} font-sans`}>Tebakan penyerang</span>
        <span />
        {rows.map((row, i) => {
          const observing = i < observe;
          const hit = mode === "predict" && bad && !observing;
          const guess = observing ? "mengamati..." : hit ? row.victim : row.other;
          const tint = hit ? RED : GREEN;
          return (
            <div key={i} className="contents">
              <span
                className="fx-in rounded border border-line-strong bg-bg px-2 py-1 text-fg-soft"
                style={stagger(i, 200)}
              >
                {row.victim}
              </span>
              <span
                className="fx-in rounded border px-2 py-1"
                style={{
                  borderColor: observing ? "var(--color-line-strong)" : alpha(tint, 40),
                  backgroundColor: observing ? "var(--color-bg)" : alpha(tint, 9),
                  color: observing ? "var(--color-muted)" : hit ? "var(--color-danger-soft)" : GREEN,
                  ...stagger(i, 200),
                }}
              >
                {guess}
              </span>
              <span
                className="fx-in flex items-center font-sans text-[11px]"
                style={{ color: tint, visibility: observing ? "hidden" : "visible", ...stagger(i, 200) }}
              >
                {hit ? "cocok" : "meleset"}
              </span>
            </div>
          );
        })}
      </div>
      <p className={`${CAPTION} fx-in text-fg-soft`} style={stagger(TOKEN_ROWS, 200)}>
        {status}
      </p>
    </div>
  );
}

function hexToBits(hex: string, bits: number): number[] {
  const h = hex.replace(/^0x/i, "");
  const out: number[] = [];
  for (let i = 0; i < bits; i++) {
    const d = h[h.length - 1 - Math.floor(i / 4)];
    const v = d ? parseInt(d, 16) : 0;
    out.push((v >> (i % 4)) & 1);
  }
  return out;
}

function lfsrNext(state: number[], taps: number[]): { state: number[]; out: number } {
  let b = 0;
  for (const t of taps) b ^= state[t] ?? 0;
  return { state: [...state.slice(1), b], out: b };
}

type LfsrSim = {
  bits: number;
  taps: number[];
  hidden: boolean;
  real: number[][];
  outs: number[];
  clones: number[][];
  preds: number[];
  total: number;
};

function buildLfsrSim(gen: Gen | undefined, seedKey: string): LfsrSim {
  const model = gen && gen.kind === "lfsr" ? gen : null;
  const bits = model ? model.bits : 16;
  const taps = model ? model.taps : [0, 2, 3, 5];
  const total = bits + 20;
  const r = rng(hashStr(seedKey));
  let real: number[] = model ? hexToBits(model.seed, bits) : [];
  const realStates: number[][] = [real];
  const outs: number[] = [0];
  const clones: number[][] = [[]];
  const preds: number[] = [0];
  let clone: number[] = [];
  for (let t = 1; t <= total; t++) {
    let out: number;
    if (model) {
      const s = lfsrNext(real, taps);
      real = s.state;
      out = s.out;
      realStates.push(real);
    } else {
      out = r() < 0.5 ? 0 : 1;
    }
    preds[t] = -1;
    if (t > bits) {
      const c = lfsrNext(clone, taps);
      clone = c.state;
      preds[t] = c.out;
      if (!model && t % 3 === 0) out = 1 - c.out;
    }
    outs[t] = out;
    if (t === bits) clone = outs.slice(1, bits + 1);
    clones[t] = clone;
  }
  return { bits, taps, hidden: !model, real: realStates, outs, clones, preds, total };
}

function Cells({
  values,
  taps,
  cols,
  order = 0,
}: {
  values: (number | null)[];
  taps?: number[];
  cols: number;
  order?: number;
}) {
  return (
    <div
      className="fx-in grid gap-[3px]"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, ...stagger(order) }}
      aria-hidden="true"
    >
      {values.map((v, i) => (
        <span
          key={i}
          className="aspect-square rounded-[3px]"
          style={{
            backgroundColor: v === null ? "var(--color-line)" : v === 1 ? ACCENT : "var(--color-bg)",
            border: v === 0 ? "1px solid var(--color-line-strong)" : "1px solid transparent",
            boxShadow: taps && taps.includes(i) ? "0 0 0 1.5px var(--color-info)" : "none",
          }}
        />
      ))}
    </div>
  );
}

// Keadaan akhir LFSR: register tiruan sudah terkunci dan prediksi sudah diperiksa.
function LfsrView({ variant, payload }: VizProps) {
  const sim = useMemo(
    () => buildLfsrSim(variant.gen, variant.id + payload.id),
    [variant.gen, variant.id, payload.id],
  );
  const cols = sim.bits > 32 ? 32 : sim.bits;

  const realCells: (number | null)[] = sim.hidden ? [] : (sim.real[sim.total] ?? sim.real[0]);
  const cloneCells: (number | null)[] = sim.clones[sim.total] ?? Array(sim.bits).fill(null);
  const stream = sim.outs.slice(1, sim.total + 1).slice(-32);
  const marks: boolean[] = [];
  for (let t = sim.bits + 1; t <= sim.total; t++) marks.push(sim.preds[t] === sim.outs[t]);
  const okCount = marks.filter(Boolean).length;
  const bad = !sim.hidden;

  const status = sim.hidden
    ? `Register tiruan terkunci, tetapi hanya ${okCount} dari ${marks.length} prediksi yang cocok. Pembangkitnya bukan LFSR, jadi modelnya salah.`
    : `Register tiruan terkunci. ${okCount} dari ${marks.length} prediksi cocok, karena rumusnya linear dan bisa disalin.`;

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>
          {sim.hidden
            ? "Pembangkit sebenarnya (keadaan internal tertutup)"
            : `Register pembangkit (${sim.bits} bit, kotak biru = titik umpan balik)`}
        </p>
        {sim.hidden ? (
          <div className="fx-in rounded border border-dashed border-line-strong bg-bg px-3 py-2 font-mono text-xs text-muted">
            seed rahasia + penghitung, dihash setiap langkah
          </div>
        ) : (
          <Cells values={realCells} taps={sim.taps} cols={cols} />
        )}
      </div>

      <div className="fx-in" style={stagger(1)}>
        <p className={`mb-1.5 ${SMALL}`}>Bit keluaran yang diamati</p>
        <div className="flex min-h-5 flex-wrap gap-[3px]" aria-hidden="true">
          {stream.map((b, i) => (
            <span
              key={i}
              className="flex h-5 w-4 items-center justify-center rounded-[3px] font-mono text-[10px]"
              style={{
                backgroundColor: b === 1 ? alpha(ACCENT, 20) : "var(--color-bg)",
                color: b === 1 ? ACCENT : "var(--color-muted)",
                border: "1px solid var(--color-line-strong)",
              }}
            >
              {b}
            </span>
          ))}
        </div>
      </div>

      <div>
        <p className={`mb-1.5 ${SMALL}`}>Register tiruan penyerang (terkunci)</p>
        <Cells values={cloneCells} cols={cols} order={2} />
      </div>

      {marks.length > 0 && (
        <div className="fx-in flex flex-wrap items-center gap-[3px]" style={stagger(3)} aria-hidden="true">
          <span className={`mr-1 ${SMALL}`}>Prediksi:</span>
          {marks.slice(-20).map((ok, i) => (
            <span
              key={i}
              className="flex h-5 w-5 items-center justify-center rounded-[3px] text-[11px]"
              style={{ backgroundColor: alpha(ok ? RED : GREEN, 13), color: ok ? RED : GREEN }}
            >
              {ok ? "✓" : "✗"}
            </span>
          ))}
        </div>
      )}
      <p
        className={`${CAPTION} fx-in`}
        style={{
          color: marks.length > 0 ? (bad ? "var(--color-danger-soft)" : GREEN) : "var(--color-fg-soft)",
          ...stagger(4),
        }}
      >
        {status}
      </p>
    </div>
  );
}

const CYCLE_FALLBACK_STEPS = 1e10; // tanda "sudah sangat banyak langkah" untuk siklus yang terlalu besar

// Keadaan akhir: siklus ditemukan (bar penuh) atau terlalu besar untuk ditemukan (bar nyaris kosong).
function CycleView({ variant }: VizProps) {
  const gen = variant.gen;
  const period = useMemo(() => {
    if (!gen || gen.kind !== "lfsr" || gen.bits > 24) return null;
    const s0 = hexToBits(gen.seed, gen.bits);
    let s = s0;
    for (let i = 1; i <= 70000; i++) {
      s = lfsrNext(s, gen.taps).state;
      let same = true;
      for (let j = 0; j < s.length; j++) {
        if (s[j] !== s0[j]) {
          same = false;
          break;
        }
      }
      if (same) return i;
    }
    return null;
  }, [gen]);

  const bits = gen && gen.bits ? gen.bits : 256;
  const steps = period ?? CYCLE_FALLBACK_STEPS;
  const seed = gen && gen.kind === "lfsr" ? gen.seed : "";

  return (
    <div className="space-y-3">
      <div className="fx-in">
        <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
          <span className="text-muted">Langkah yang sudah dijalankan</span>
          <span className="font-mono text-fg">{dots(steps)}</span>
        </div>
        <div className="h-3 overflow-hidden rounded bg-bg">
          <div
            className="h-full rounded"
            style={{ width: `${period ? 100 : 1.5}%`, backgroundColor: period ? RED : GREEN }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted" aria-hidden="true">
          <span>0</span>
          <span>{period ? `${dots(period)} langkah` : `2^${bits} langkah`}</span>
        </div>
      </div>
      <p
        className={`${CAPTION} fx-in`}
        style={{ color: period ? "var(--color-danger-soft)" : GREEN, ...stagger(1) }}
      >
        {period
          ? `Keadaan awal ${seed} muncul lagi setelah ${dots(period)} langkah. Urutan mulai berulang, jadi seluruh urutan bisa dipelajari dari satu siklus.`
          : `Siklusnya sekitar 2^${bits} langkah. Setelah ${dots(steps)} langkah pun belum ada tanda pengulangan, dan tidak akan pernah ada dalam waktu yang masuk akal.`}
      </p>
    </div>
  );
}

function RowsView({ result, L }: VizProps) {
  const tape = result?.tape;
  if (!tape) return <p className="text-sm text-muted">{L.noTape}</p>;

  const seen = tape.seen;
  const parts = seen.map((s) => {
    const i = s.indexOf(": ");
    return i >= 0 ? s.slice(i + 2) : s;
  });
  const identical = parts.every((p) => p === parts[0]);
  const bad = result ? result.outcome !== "neutralized" : false;
  const verdictColor = identical ? "var(--color-danger-soft)" : GREEN;
  const gotTint = bad ? RED : GREEN;

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>{L.seenLabel}</p>
        <div className="flex flex-col gap-1.5">
          {seen.map((s, i) => (
            <span
              key={i}
              className="fx-in min-w-0 max-w-full self-start break-all rounded border bg-bg px-2 py-1 font-mono text-xs"
              style={{ borderColor: alpha(identical ? RED : GREEN, 40), color: verdictColor, ...stagger(i, 200) }}
            >
              {s}
            </span>
          ))}
        </div>
      </div>
      <p className={`${CAPTION} fx-in`} style={{ color: verdictColor, ...stagger(seen.length, 200) }}>
        {identical ? "Hasilnya identik." : "Hasilnya berbeda."}
      </p>
      <div className="fx-in" style={stagger(seen.length + 1, 200)}>
        <p className={`mb-1.5 ${SMALL}`}>{L.gotLabel}</p>
        <span
          className="inline-block max-w-full break-words rounded border px-2 py-1 font-mono text-xs"
          style={{
            borderColor: alpha(gotTint, 40),
            backgroundColor: alpha(gotTint, 9),
            color: bad ? "var(--color-danger-soft)" : GREEN,
          }}
        >
          {tape.got}
        </span>
      </div>
    </div>
  );
}

const WORDLIST = Math.pow(2, 20);
const LANES = [
  { id: "md5", label: "MD5 tanpa salt", rate: 1e10, color: RED },
  { id: "sha256", label: "SHA-256 tanpa salt", rate: 1e9, color: "var(--color-warn)" },
  { id: "argon2", label: "Argon2 dengan salt", rate: 100, color: GREEN },
];

// Panjang batang = waktu untuk menghabiskan daftar, dalam skala logaritmik (selaras dengan keterangan di bawahnya).
const lanePct = (rate: number) => {
  const logScale = (r: number) => 1 + Math.log10(WORDLIST / r / 1e-4);
  return (logScale(rate) / logScale(LANES[LANES.length - 1].rate)) * 100;
};

function RaceView({ result }: VizProps) {
  const mine = result?.viz?.lane;
  return (
    <div className="space-y-3">
      <p className={SMALL}>
        Daftar yang sama berisi sekitar satu juta password umum dicoba ke tiga cara penyimpanan.
      </p>
      <div className="space-y-3">
        {LANES.map((l, i) => {
          const isMine = mine === l.id;
          return (
            <div key={l.id} className="fx-in" style={stagger(i, 200)}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                <span className={isMine ? "text-accent" : "text-muted"}>
                  {l.label}
                  {isMine ? " (dipakai varian ini)" : ""}
                </span>
                <span className="font-mono text-fg">{fmtTime(WORDLIST / l.rate)}</span>
              </div>
              <div
                className="h-3 overflow-hidden rounded bg-bg"
                style={isMine ? { boxShadow: `0 0 0 1px ${alpha(ACCENT, 53)}` } : undefined}
              >
                <div
                  className="h-full rounded"
                  style={{ width: `${lanePct(l.rate)}%`, backgroundColor: l.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <p className={`${CAPTION} fx-in text-fg-soft`} style={stagger(LANES.length, 200)}>
        Selisih waktunya diperlihatkan dalam skala logaritmik. Hash cepat selesai hampir seketika,
        sedangkan hashing adaptif dengan salt membuat tiap tebakan mahal.
      </p>
    </div>
  );
}

const LOCK = [
  "..####..",
  ".#....#.",
  ".#....#.",
  "########",
  "########",
  "###..###",
  "###..###",
  "########",
];
// Dua warna terakhir sebelum "muted" tidak ada di token tema; khusus untuk membedakan blok terenkripsi.
const PALETTE = [
  "var(--color-info)",
  "var(--color-warn)",
  "var(--color-ok)",
  "var(--color-danger)",
  "#BC8CFF",
  "#39C5CF",
  "var(--color-accent)",
  "var(--color-muted)",
];

function BlocksView({ variant, payload, result }: VizProps) {
  const mode = result?.viz?.mode ?? "ecb";
  const bad = result ? result.outcome !== "neutralized" : false;

  const cells = useMemo(() => {
    const out: { plain: boolean; color: string }[] = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const plain = LOCK[r][c] === "#";
        let color: string;
        if (mode === "gcm") color = PALETTE[hashStr(`${variant.id}${payload.id}${r}${c}`) % PALETTE.length];
        else if (mode === "xor") color = PALETTE[(hashStr(`${plain ? 1 : 0}:${c % 3}`) + 2) % PALETTE.length];
        else color = plain ? "var(--color-info)" : "var(--color-warn)";
        out.push({ plain, color });
      }
    }
    return out;
  }, [mode, variant.id, payload.id]);

  const grid = (encrypted: boolean, order: number) => (
    <div
      className="fx-in grid w-full max-w-[9rem] gap-[2px]"
      style={{ gridTemplateColumns: "repeat(8, minmax(0, 1fr))", ...stagger(order) }}
      aria-hidden="true"
    >
      {cells.map((cell, i) => (
        <span
          key={i}
          className="aspect-square rounded-[2px]"
          style={{
            backgroundColor: encrypted ? cell.color : cell.plain ? "var(--color-fg)" : "var(--color-bg)",
            border: encrypted || cell.plain ? "1px solid transparent" : "1px solid var(--color-line-strong)",
          }}
        />
      ))}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <p className={`mb-1.5 ${SMALL}`}>Data asli</p>
          {grid(false, 0)}
        </div>
        <span className="text-muted" aria-hidden="true">
          →
        </span>
        <div>
          <p className={`mb-1.5 ${SMALL}`}>Setelah dienkripsi</p>
          {grid(true, 1)}
        </div>
      </div>
      <p
        className={`${CAPTION} fx-in`}
        style={{ color: bad ? "var(--color-danger-soft)" : GREEN, ...stagger(2) }}
      >
        {bad
          ? "Bentuk data asli masih terlihat, tanpa perlu kunci. Blok yang sama menghasilkan hasil yang sama."
          : "Tidak ada bentuk yang terlihat. Blok yang sama menghasilkan hasil yang berbeda."}
      </p>
    </div>
  );
}

function VizBody({ kind, props }: { kind: VizKind; props: VizProps }) {
  switch (kind) {
    case "predict":
    case "blind":
      return <TokenStream {...props} mode={kind} />;
    case "lfsr":
      return <LfsrView {...props} />;
    case "cycle":
      return <CycleView {...props} />;
    case "race":
      return <RaceView {...props} />;
    case "blocks":
      return <BlocksView {...props} />;
    case "rows":
      return <RowsView {...props} />;
    default:
      return <SeedWindow {...props} />;
  }
}

function VizPanel(props: VizProps & { onReplay: () => void }) {
  const { payload, result, animKey, L, onReplay } = props;
  const kind: VizKind = payload.viz ?? (result?.remaining !== undefined ? "window" : "rows");

  return (
    <VizFrame
      title={L.vizTitle}
      hint={L.vizHint}
      payloadId={payload.id}
      animKey={animKey}
      onReplay={onReplay}
      centered
    >
      {result ? <VizBody kind={kind} props={props} /> : <p className="text-sm text-muted">{L.missing}</p>}
    </VizFrame>
  );
}

export default function EntropySimulation({ config }: { config: EntropyConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };
  const maxBits = config.maxBits ?? 128;
  const defaultRate = config.rate ?? 1e9;

  return (
    <SimulationShell
      config={config}
      labels={L}
      controlsTitle="Pilih implementasi, lalu lihat apa yang terjadi"
      gridClass="lg:items-stretch"
      renderBelow={(c) => (
        <SpacePanel
          result={c.result}
          payload={c.payload}
          maxBits={maxBits}
          defaultRate={defaultRate}
          animKey={c.animKey}
          L={L}
        />
      )}
      renderRight={(c) => (
        <VizPanel
          variant={c.variant}
          payload={c.payload}
          result={c.result}
          animKey={c.animKey}
          L={L}
          onReplay={c.replay}
        />
      )}
    />
  );
}
