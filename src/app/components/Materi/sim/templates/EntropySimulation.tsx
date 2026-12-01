"use client";

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import SimulationShell, { VizFrame } from "../SimulationShell";
import { useSeenOnce } from "../hooks";
import { dots } from "../format";
import {
  ACCENT,
  AMBER,
  BLUE,
  GREEN,
  LINE,
  MUTED,
  RED,
  TONE,
  alpha,
  cssVars,
  delayed,
  isBad,
  stagger,
} from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";
import { Card, PanelHeader } from "../../../../ui";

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
    "Angka dan nilai pada visualisasi ini ilustrasi. Kecepatan tebakan diasumsikan {rate} per detik.",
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

const CAPTION = "text-sm leading-relaxed";
const SMALL = "text-xs text-muted";
const BAR_STEP = 120; // jeda antar baris batang (ms)

/* Teks kesimpulan yang muncul belakangan. */
function Caption({
  tone = "text-fg-soft",
  delay = 0,
  children,
}: {
  tone?: string;
  delay?: number;
  children: ReactNode;
}) {
  return (
    <p className={`${CAPTION} fx-in ${tone}`} style={delayed(delay)}>
      {children}
    </p>
  );
}

/* Satu baris batang: dipakai ruang tebakan, siklus, dan balapan.
   grow: skala awal batang (0 = tumbuh dari nol, 2 = mulai dua kali lebih lebar lalu menyusut).
         Tanpa grow batang langsung tampil di lebar akhir.
   tintFrom: warna awal yang berubah ke warna akhir (kelas `fill`) selama animasi.
   valueDelay: nilai di kanan baru muncul setelah sekian ms sejak batang mulai. */
function BarRow({
  label,
  labelClass = "text-muted",
  value,
  valueDelay,
  widthPct,
  fill,
  grow,
  tintFrom,
  ms = 1000,
  order = 0,
  trackClass = "",
  footer,
}: {
  label: ReactNode;
  labelClass?: string;
  value: string;
  valueDelay?: number;
  widthPct: number;
  fill: string;
  grow?: number;
  tintFrom?: string;
  ms?: number;
  order?: number;
  trackClass?: string;
  footer?: ReactNode;
}) {
  const start = order * BAR_STEP;
  const fillCls = ["h-full rounded", fill, grow !== undefined && "fx-grow", tintFrom && "fx-tint"]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="fx-in" style={delayed(start)}>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
        <span className={labelClass}>{label}</span>
        <span
          className={`font-mono text-fg ${valueDelay !== undefined ? "fx-in" : ""}`}
          style={valueDelay !== undefined ? delayed(start + valueDelay) : undefined}
        >
          {value}
        </span>
      </div>
      <div className={`h-3 overflow-hidden rounded bg-bg ${trackClass}`}>
        <div
          className={fillCls}
          style={{
            width: `${widthPct}%`,
            ...cssVars({
              "--grow-from": grow,
              "--grow-ms": `${ms}ms`,
              "--tint-ms": `${ms}ms`,
              "--tint-from": tintFrom,
            }),
            ...delayed(start),
          }}
        />
      </div>
      {footer && (
        <div className="mt-1 flex justify-between text-[10px] text-muted" aria-hidden="true">
          {footer}
        </div>
      )}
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
  const tone = isBad(result) ? TONE.bad : TONE.good;
  const pct = (b: number) => Math.min(100, Math.max(1.5, (b / maxBits) * 100));

  let summary = "";
  if (rem !== undefined) {
    summary =
      rem <= 0
        ? L.noGuessNeeded
        : `${fmtSpace(rem)}. Waktu yang dibutuhkan: ${fmtTime(Math.pow(2, rem) / rate)} pada ${fmtRate(rate)} tebakan per detik.`;
  }

  return (
    <Card className="flex h-full flex-col">
      <PanelHeader>
        <span className="font-medium text-fg">{L.spaceTitle}</span>
        <span className="rounded border border-line px-1.5 py-0.5 font-mono text-muted">
          {payload.id.toUpperCase()}
        </span>
        <span>{L.spaceHint}</span>
      </PanelHeader>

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
                  value={`${claimed} bit`}
                  widthPct={pct(claimed)}
                  fill="bg-muted"
                />
              )}
              {/* Batang mulai selebar klaim di atas kertas, lalu menyusut ke ukuran sebenarnya. */}
              <BarRow
                label={L.remainingLabel}
                value={`${rem} bit`}
                widthPct={pct(rem)}
                fill={tone.bg}
                grow={claimed !== undefined ? pct(claimed) / pct(rem) : 0}
                tintFrom={claimed !== undefined ? MUTED : undefined}
                order={1}
              />
              <div className="flex justify-between text-[10px] text-muted" aria-hidden="true">
                <span>0 bit</span>
                <span>{maxBits} bit</span>
              </div>
            </div>
            <p
              className="fx-in border-t border-line pt-3 text-sm leading-relaxed text-fg-soft"
              style={delayed(1100)}
            >
              {summary}
            </p>
          </>
        )}
        <p className="text-[11px] leading-relaxed text-muted">
          {L.assumption.replace("{rate}", fmtRate(defaultRate))}
        </p>
      </div>
    </Card>
  );
}

type VizProps = {
  variant: Variant;
  payload: Payload;
  result: Result | undefined;
  L: Required<Labels>;
};

/* ---- window: ruang meredup, kursor menyapu jendela yang nyata ---- */

const GRID = 120;
const SWEEP_MS = 40; // waktu kursor per sel
const CELL_FROM = alpha(ACCENT, 25);

function SeedWindow({ variant, payload, result }: VizProps) {
  const rem = result?.remaining ?? 0;
  const claimed = result?.claimed;
  const bad = isBad(result);
  const shrunk = claimed !== undefined && rem < claimed;
  // k = lebar jendela yang benar-benar harus dicoba.
  const k =
    rem <= 0
      ? 1
      : shrunk
        ? Math.max(2, Math.min(GRID, Math.round((GRID * rem) / (claimed as number))))
        : GRID;
  const target = bad ? (k === 1 ? 0 : hashStr(variant.id + payload.id) % k) : -1;
  // Kursor berhenti di nilai yang benar (rentan), atau tak pernah sampai (aman).
  const cursor = bad ? target : Math.min(k - 1, 30);
  const sweepEnd = (cursor + 1) * SWEEP_MS;

  let status: string;
  if (bad && rem <= 0) status = "Tidak ada yang perlu dicoba. Nilainya langsung dihitung atau dicocokkan.";
  else if (bad) status = "Hanya jendela kecil ini yang perlu dicoba, lalu nilainya ketemu.";
  else status = "Ruang tebakan tetap terlalu luas. Tebakan tidak pernah sampai ke nilai yang benar.";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-12 gap-1" aria-hidden="true">
        {Array.from({ length: GRID }, (_, i) => {
          let cls: string;
          let delay: number | null = null;
          if (i >= k) {
            cls = "bg-line opacity-40 scale-75";
            delay = i * 6;
          } else if (bad && i === target) {
            cls = "bg-danger scale-125";
            delay = i * SWEEP_MS;
          } else if (!bad && i === cursor) {
            cls = "bg-accent";
            delay = i * SWEEP_MS;
          } else if (i < cursor) {
            cls = "bg-muted/50";
            delay = i * SWEEP_MS;
          } else {
            cls = "bg-accent/25";
          }
          return (
            <span
              key={i}
              className={`aspect-square rounded-sm ${cls} ${delay !== null ? "fx-tint" : ""}`}
              style={delay !== null ? { ...cssVars({ "--tint-from": CELL_FROM }), ...delayed(delay) } : undefined}
            />
          );
        })}
      </div>
      <Caption delay={sweepEnd + 200}>{status}</Caption>
    </div>
  );
}

/* ---- predict / blind: token sistem di samping tebakan penyerang ---- */

const TOKEN_ROWS = 7;
const TOKEN_STEP = 450;

function TokenStream({ variant, payload, result, mode }: VizProps & { mode: "predict" | "blind" }) {
  const bad = isBad(result);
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
          const tone = hit ? TONE.bad : TONE.good;
          const guess = observing ? "mengamati..." : hit ? row.victim : row.other;
          return (
            <div key={i} className="contents">
              {/* Tiga tahap per baris: token sistem, tebakan, lalu cocok/meleset. */}
              <span
                className="fx-in rounded border border-line-strong bg-bg px-2 py-1 text-fg-soft"
                style={stagger(i, TOKEN_STEP)}
              >
                {row.victim}
              </span>
              <span
                className={`fx-in rounded border px-2 py-1 ${
                  observing ? "border-line-strong bg-bg text-muted" : tone.chip
                }`}
                style={stagger(i, TOKEN_STEP, 200)}
              >
                {guess}
              </span>
              <span
                className={`fx-in flex items-center font-sans text-[11px] ${tone.text} ${
                  observing ? "invisible" : ""
                }`}
                style={stagger(i, TOKEN_STEP, 400)}
              >
                {hit ? "cocok" : "meleset"}
              </span>
            </div>
          );
        })}
      </div>
      <Caption delay={TOKEN_ROWS * TOKEN_STEP}>{status}</Caption>
    </div>
  );
}

/* ---- lfsr: shift register sungguhan, dan penyerang yang menirunya ---- */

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

/* Penghitung langkah untuk LFSR, satu-satunya animasi yang memakai timer.
   Baru jalan setelah `active`, berhenti sendiri di `max`, dan bila gerakan dikurangi
   langsung loncat ke langkah terakhir. */
function useClock(active: boolean, ms: number, max: number): number {
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setN(max));
      return () => cancelAnimationFrame(id);
    }
    let step = 0;
    const id = setInterval(() => {
      step += 1;
      setN(step);
      if (step >= max) clearInterval(id);
    }, ms);
    return () => clearInterval(id);
  }, [active, ms, max]);

  return n;
}

// Dibungkus memo: tiap langkah hanya sel yang nilainya berubah yang digambar ulang.
const Cell = memo(function Cell({ v, tap }: { v: number | null; tap: boolean }) {
  const fill =
    v === null
      ? "border-transparent bg-line"
      : v === 1
        ? "border-transparent bg-accent"
        : "border-line-strong bg-bg";
  return <span className={`aspect-square rounded-[3px] border ${fill} ${tap ? "ring-[1.5px] ring-info" : ""}`} />;
});

function Cells({ values, taps, cols }: { values: (number | null)[]; taps?: number[]; cols: number }) {
  return (
    <div
      className="grid gap-[3px]"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {values.map((v, i) => (
        <Cell key={i} v={v} tap={!!taps?.includes(i)} />
      ))}
    </div>
  );
}

function LfsrView({ variant, payload }: VizProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen] = useSeenOnce(ref);
  const sim = useMemo(
    () => buildLfsrSim(variant.gen, variant.id + payload.id),
    [variant.gen, variant.id, payload.id],
  );
  const n = useClock(seen, sim.bits > 32 ? 70 : 150, sim.total);
  const cols = sim.bits > 32 ? 32 : sim.bits;
  const locked = n >= sim.bits;

  const realCells: (number | null)[] = sim.hidden ? [] : (sim.real[n] ?? sim.real[0]);
  const cloneCells: (number | null)[] = locked
    ? (sim.clones[n] ?? Array(sim.bits).fill(null))
    : Array.from({ length: sim.bits }, (_, i) => (i < n ? sim.outs[i + 1] : null));

  const stream = sim.outs.slice(1, n + 1).slice(-32);
  const marks: boolean[] = [];
  for (let t = sim.bits + 1; t <= n; t++) marks.push(sim.preds[t] === sim.outs[t]);
  const okCount = marks.filter(Boolean).length;
  const bad = !sim.hidden;

  let status = "Pembangkit berjalan satu langkah demi satu langkah.";
  if (n > 0 && !locked) status = "Penyerang mencatat bit keluaran dan mengisi register tiruannya.";
  if (locked && marks.length > 0) {
    status = sim.hidden
      ? `Register tiruan terkunci, tetapi hanya ${okCount} dari ${marks.length} prediksi yang cocok. Pembangkitnya bukan LFSR, jadi modelnya salah.`
      : `Register tiruan terkunci. ${okCount} dari ${marks.length} prediksi cocok, karena rumusnya linear dan bisa disalin.`;
  }
  const statusTone = locked && marks.length > 0 ? (bad ? TONE.bad.soft : TONE.good.text) : "text-fg-soft";

  return (
    <div ref={ref} className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>
          {sim.hidden
            ? "Pembangkit sebenarnya (keadaan internal tertutup)"
            : `Register pembangkit (${sim.bits} bit, kotak biru = titik umpan balik)`}
        </p>
        {sim.hidden ? (
          <div className="rounded border border-dashed border-line-strong bg-bg px-3 py-2 font-mono text-xs text-muted">
            seed rahasia + penghitung, dihash setiap langkah
          </div>
        ) : (
          <Cells values={realCells} taps={sim.taps} cols={cols} />
        )}
      </div>

      <div>
        <p className={`mb-1.5 ${SMALL}`}>Bit keluaran yang diamati</p>
        <div className="flex min-h-5 flex-wrap gap-[3px]" aria-hidden="true">
          {stream.map((b, i) => (
            <span
              key={i}
              className={`flex h-5 w-4 items-center justify-center rounded-[3px] border border-line-strong font-mono text-[10px] ${
                b === 1 ? "bg-accent/20 text-accent" : "bg-bg text-muted"
              }`}
            >
              {b}
            </span>
          ))}
        </div>
      </div>

      <div>
        <p className={`mb-1.5 ${SMALL}`}>Register tiruan penyerang{locked ? " (terkunci)" : ""}</p>
        <Cells values={cloneCells} cols={cols} />
      </div>

      {marks.length > 0 && (
        <div className="flex flex-wrap items-center gap-[3px]" aria-hidden="true">
          <span className={`mr-1 ${SMALL}`}>Prediksi:</span>
          {marks.slice(-20).map((ok, i) => (
            <span
              key={i}
              className={`flex h-5 w-5 items-center justify-center rounded-[3px] text-[11px] ${
                ok ? "bg-danger/10 text-danger" : "bg-ok/10 text-ok"
              }`}
            >
              {ok ? "✓" : "✗"}
            </span>
          ))}
        </div>
      )}
      <p className={`${CAPTION} ${statusTone}`}>{status}</p>
    </div>
  );
}

/* ---- cycle: register pendek kehabisan keadaan lalu mengulang ---- */

const CYCLE_FALLBACK_STEPS = 1e10; // tanda "sudah sangat banyak langkah" untuk siklus yang terlalu besar
const CYCLE_MS = 2800;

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
      {/* Siklus ketemu: batang penuh, oranye berubah merah. Terlalu besar: batang nyaris kosong. */}
      <BarRow
        label="Langkah yang sudah dijalankan"
        value={dots(steps)}
        valueDelay={period ? CYCLE_MS : undefined}
        widthPct={period ? 100 : 1.5}
        fill={period ? TONE.bad.bg : TONE.good.bg}
        grow={0}
        tintFrom={period ? ACCENT : undefined}
        ms={period ? CYCLE_MS : 800}
        footer={
          <>
            <span>0</span>
            <span>{period ? `${dots(period)} langkah` : `2^${bits} langkah`}</span>
          </>
        }
      />
      <Caption tone={period ? TONE.bad.soft : TONE.good.text} delay={period ? CYCLE_MS : BAR_STEP}>
        {period
          ? `Keadaan awal ${seed} muncul lagi setelah ${dots(period)} langkah. Urutan mulai berulang, jadi seluruh urutan bisa dipelajari dari satu siklus.`
          : `Siklusnya sekitar 2^${bits} langkah. Setelah ${dots(steps)} langkah pun belum ada tanda pengulangan, dan tidak akan pernah ada dalam waktu yang masuk akal.`}
      </Caption>
    </div>
  );
}

/* ---- rows: percobaan yang sama diulang, apakah hasilnya identik? ---- */

const ROW_STEP = 450;

function RowsView({ result, L }: VizProps) {
  const tape = result?.tape;
  if (!tape) return <p className="text-sm text-muted">{L.noTape}</p>;

  const seen = tape.seen;
  const parts = seen.map((s) => {
    const i = s.indexOf(": ");
    return i >= 0 ? s.slice(i + 2) : s;
  });
  const identical = parts.every((p) => p === parts[0]);
  const verdict = identical ? TONE.bad : TONE.good;
  const got = isBad(result) ? TONE.bad : TONE.good;

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>{L.seenLabel}</p>
        <div className="flex flex-col gap-1.5">
          {seen.map((s, i) => (
            <span
              key={i}
              className={`fx-in min-w-0 max-w-full self-start break-all rounded border px-2 py-1 font-mono text-xs ${verdict.chip}`}
              style={stagger(i, ROW_STEP)}
            >
              {s}
            </span>
          ))}
        </div>
      </div>
      <Caption tone={verdict.soft} delay={seen.length * ROW_STEP}>
        {identical ? "Hasilnya identik." : "Hasilnya berbeda."}
      </Caption>
      <div className="fx-in" style={delayed((seen.length + 1) * ROW_STEP)}>
        <p className={`mb-1.5 ${SMALL}`}>{L.gotLabel}</p>
        <span className={`inline-block max-w-full break-words rounded border px-2 py-1 font-mono text-xs ${got.chip}`}>
          {tape.got}
        </span>
      </div>
    </div>
  );
}

/* ---- race: daftar kata yang sama melawan tiga cara menyimpan password ---- */

const WORDLIST = Math.pow(2, 20); // sekitar satu juta password umum
const LANES = [
  { id: "md5", label: "MD5 tanpa salt", rate: 1e10, fill: "bg-danger" },
  { id: "sha256", label: "SHA-256 tanpa salt", rate: 1e9, fill: "bg-warn" },
  { id: "argon2", label: "Argon2 dengan salt", rate: 100, fill: "bg-ok" },
];

/* Satu skala untuk panjang batang dan durasinya: waktu menghabiskan daftar, dalam skala logaritmik.
   Batang yang lebih lama lebih panjang dan jalan lebih lama, jadi tampak seperti balapan. */
const logScale = (rate: number) => 1 + Math.log10(WORDLIST / rate / 1e-4);
const MAX_SCALE = logScale(LANES[LANES.length - 1].rate);
const LANE_VIEW = LANES.map((l) => ({
  ...l,
  pct: (logScale(l.rate) / MAX_SCALE) * 100,
  ms: Math.round(180 + 520 * logScale(l.rate)),
}));
const RACE_END = Math.max(...LANE_VIEW.map((l) => l.ms)) + LANE_VIEW.length * BAR_STEP;

function RaceView({ result }: VizProps) {
  const mine = result?.viz?.lane;
  return (
    <div className="space-y-3">
      <p className={SMALL}>
        Daftar yang sama berisi sekitar satu juta password umum dicoba ke tiga cara penyimpanan.
      </p>
      <div className="space-y-3">
        {LANE_VIEW.map((l, i) => {
          const isMine = mine === l.id;
          return (
            <BarRow
              key={l.id}
              label={`${l.label}${isMine ? " (dipakai varian ini)" : ""}`}
              labelClass={isMine ? "text-accent" : "text-muted"}
              value={fmtTime(WORDLIST / l.rate)}
              valueDelay={l.ms}
              widthPct={l.pct}
              fill={l.fill}
              grow={0}
              ms={l.ms}
              order={i}
              trackClass={isMine ? "ring-1 ring-accent/50" : ""}
            />
          );
        })}
      </div>
      <Caption delay={RACE_END}>
       Visualisasi selisih waktu
      </Caption>
    </div>
  );
}

/* ---- blocks: apakah bentuk data bertahan setelah dienkripsi? ---- */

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
// Ungu dan sian tidak ada di token tema; khusus untuk membedakan blok terenkripsi.
const PALETTE = [BLUE, AMBER, GREEN, RED, "#BC8CFF", "#39C5CF", ACCENT, MUTED];
const CELL_STEP = 35;

function BlocksView({ variant, payload, result }: VizProps) {
  const mode = result?.viz?.mode ?? "ecb";
  const bad = isBad(result);

  const cells = useMemo(() => {
    const out: { plain: boolean; color: string }[] = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const plain = LOCK[r][c] === "#";
        let color: string;
        if (mode === "gcm") color = PALETTE[hashStr(`${variant.id}${payload.id}${r}${c}`) % PALETTE.length];
        else if (mode === "xor") color = PALETTE[(hashStr(`${plain ? 1 : 0}:${c % 3}`) + 2) % PALETTE.length];
        else color = plain ? BLUE : AMBER;
        out.push({ plain, color });
      }
    }
    return out;
  }, [mode, variant.id, payload.id]);

  const grid = (encrypted: boolean) => (
    <div className="grid w-full max-w-[9rem] grid-cols-8 gap-[2px]" aria-hidden="true">
      {cells.map((cell, i) =>
        encrypted ? (
          // Sel terenkripsi terisi satu per satu: dari abu ke warna akhirnya.
          <span
            key={i}
            className="fx-tint aspect-square rounded-[2px] border border-transparent"
            style={{
              backgroundColor: cell.color,
              ...cssVars({ "--tint-from": LINE }),
              ...stagger(i, CELL_STEP, 300),
            }}
          />
        ) : (
          <span
            key={i}
            className={`aspect-square rounded-[2px] border ${
              cell.plain ? "border-transparent bg-fg" : "border-line-strong bg-bg"
            }`}
          />
        ),
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <p className={`mb-1.5 ${SMALL}`}>Data asli</p>
          {grid(false)}
        </div>
        <span className="text-muted" aria-hidden="true">
          →
        </span>
        <div>
          <p className={`mb-1.5 ${SMALL}`}>Setelah dienkripsi</p>
          {grid(true)}
        </div>
      </div>
      <Caption tone={bad ? TONE.bad.soft : TONE.good.text} delay={300 + cells.length * CELL_STEP}>
        {bad
          ? "Bentuk data asli masih terlihat, tanpa perlu kunci. Blok yang sama menghasilkan hasil yang sama."
          : "Tidak ada bentuk yang terlihat. Blok yang sama menghasilkan hasil yang berbeda."}
      </Caption>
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

function VizPanel(props: VizProps & { animKey: string; onReplay: () => void }) {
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