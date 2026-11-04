"use client";

import { useMemo } from "react";
import SimulationShell from "../SimulationShell";
import { useTicker } from "../hooks";
import { dots } from "../format";
import { GREEN, ORANGE, RED } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";

/* ------------------------------------------------------------------ */
/* Template "entropy": ruang tebakan yang tampak besar di atas kertas  */
/* tetapi runtuh ketika pembangkit nilainya lemah.                     */
/* ------------------------------------------------------------------ */

// Animasi mana yang menjelaskan sebuah skenario.
type VizKind = "window" | "predict" | "blind" | "lfsr" | "cycle" | "rows" | "race" | "blocks";
// Skenario (kuncinya tetap `payloads` supaya seed lama tetap cocok).
type Payload = BasePayload & { viz?: VizKind };
// Cara sebuah varian membangkitkan nilai (dipakai animasi register).
type Gen =
  | { kind: "lfsr"; bits: number; taps: number[]; seed: string }
  | { kind: "hash"; bits?: number };
// Yang bisa dilihat penyerang, dan kesimpulan yang berhasil ia tarik.
type Tape = { seen: string[]; got: string };
type Result = BaseResult & {
  stoppedAt?: string | null;
  // Ruang pencarian dalam bit. `claimed` = yang tampak besar di atas kertas,
  // `remaining` = yang sungguh harus dicari penyerang.
  claimed?: number;
  remaining?: number;
  // Tebakan per detik untuk hasil ini (bawaan config.rate).
  rate?: number;
  // Ditampilkan menggantikan batang bila serangan tidak diukur lewat tebakan.
  metric?: string;
  tape?: Tape;
  // Data tambahan untuk animasi tertentu: jalur hash mana, mode cipher mana.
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
  maxBits?: number; // lebar lintasan batang, dalam bit (bawaan 128)
  rate?: number; // tebakan per detik (bawaan 1e9)
};

/* ------------------------------------------------------------------ */
/* Pembantu kecil                                                      */
/* ------------------------------------------------------------------ */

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

// Pembangkit deterministik kecil, supaya skenario yang sama selalu berjalan sama.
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

/* ------------------------------------------------------------------ */
/* Panel 1: ruang tebakan. Batang yang menyusut adalah pelajarannya    */
/* ------------------------------------------------------------------ */

function BarRow({
  label,
  valueText,
  widthPct,
  color,
}: {
  label: string;
  valueText: string;
  widthPct: number;
  color: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
        <span className="text-[#8B949E]">{label}</span>
        <span className="font-mono text-[#E6EDF3]">{valueText}</span>
      </div>
      <div className="h-3 overflow-hidden rounded bg-[#0D1117]">
        <div
          className="h-full rounded transition-[width,background-color] duration-1000 ease-in-out motion-reduce:transition-none"
          style={{ width: `${widthPct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function SpacePanel({
  result,
  payload,
  maxBits,
  defaultRate,
  assembled,
  token,
  L,
}: {
  result: Result | undefined;
  payload: Payload;
  maxBits: number;
  defaultRate: number;
  assembled: boolean;
  token: string;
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
    <div className="flex h-full flex-col rounded-lg border border-[#21262D] bg-[#161B22]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
        <span className="font-medium text-[#E6EDF3]">{L.spaceTitle}</span>
        <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[#F85149]">
          {payload.id.toUpperCase()}
        </span>
        <span>{L.spaceHint}</span>
      </div>

      {/* diberi key token agar pilihan baru dipasang ulang di keadaan awal */}
      <div key={token} className="flex flex-1 flex-col justify-center gap-4 p-4">
        {!result ? (
          <p className="text-sm text-[#8B949E]">{L.missing}</p>
        ) : rem === undefined ? (
          <p className="text-sm leading-relaxed text-[#C9D1D9]">{result.metric ?? L.noSpace}</p>
        ) : (
          <>
            <div className="space-y-3">
              {claimed !== undefined && (
                <BarRow
                  label={L.claimedLabel}
                  valueText={`${claimed} bit`}
                  widthPct={pct(claimed)}
                  color="#8B949E"
                />
              )}
              <BarRow
                label={L.remainingLabel}
                valueText={`${rem} bit`}
                widthPct={assembled ? pct(rem) : pct(claimed ?? rem)}
                color={assembled ? color : "#8B949E"}
              />
              <div className="flex justify-between text-[10px] text-[#8B949E]" aria-hidden="true">
                <span>0 bit</span>
                <span>{maxBits} bit</span>
              </div>
            </div>
            <p
              className="border-t border-[#21262D] pt-3 text-sm leading-relaxed text-[#C9D1D9] transition-opacity duration-500 motion-reduce:transition-none"
              style={{ opacity: assembled ? 1 : 0, transitionDelay: assembled ? "900ms" : "0ms" }}
            >
              {summary}
            </p>
          </>
        )}
        <p className="text-[11px] leading-relaxed text-[#8B949E]">
          {L.assumption.replace("{rate}", fmtRate(defaultRate))}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel 2: satu animasi per skenario                                  */
/* ------------------------------------------------------------------ */

type VizProps = {
  variant: Variant;
  payload: Payload;
  result: Result | undefined;
  token: string;
  run: boolean;
  L: Required<Labels>;
};

const CAPTION = "text-sm leading-relaxed";
const SMALL = "text-xs text-[#8B949E]";

/* ---- window: seluruh ruang meredup, hanya jendela pencarian nyata yang tersisa ---- */

const GRID = 120;

function SeedWindow({ variant, payload, result, token, run }: VizProps) {
  const rem = result?.remaining ?? 0;
  const claimed = result?.claimed;
  const bad = result ? result.outcome !== "neutralized" : false;
  const shrunk = claimed !== undefined && rem < claimed;
  const k =
    rem <= 0
      ? 1
      : shrunk
        ? Math.max(2, Math.min(GRID, Math.round((GRID * rem) / (claimed as number))))
        : GRID;
  const target = bad ? (k === 1 ? 0 : hashStr(variant.id + payload.id) % k) : -1;
  const limit = bad ? target : Math.min(k - 1, 30);

  const n = useTicker(token, run, 60, GRID + 25);
  const cursor = Math.min(n - 20, limit);
  const found = bad && n - 20 >= target && n >= 20;
  const scanning = n >= 20 && !found;
  const stalled = !bad && n - 20 >= limit && n >= 20;

  let status = "";
  if (!run || n < 20) status = "Seluruh kemungkinan terlihat luas. Mana yang benar-benar harus dicoba?";
  else if (found && rem <= 0) status = "Tidak ada yang perlu dicoba. Nilainya langsung dihitung atau dicocokkan.";
  else if (found) status = "Hanya jendela kecil ini yang perlu dicoba, lalu nilainya ketemu.";
  else if (stalled) status = "Ruang tebakan tetap terlalu luas. Tebakan tidak pernah sampai ke nilai yang benar.";
  else status = "Penyerang mencoba satu per satu.";

  return (
    <div className="space-y-3">
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: "repeat(12, minmax(0, 1fr))" }}
        aria-hidden="true"
      >
        {Array.from({ length: GRID }, (_, i) => {
          const inWin = i < k;
          const isHit = found && i === target;
          const isCursor = scanning && i === cursor;
          const swept = n >= 20 && i < cursor && inWin;
          let bg = "#21262D";
          if (run && inWin) bg = "#F0883E40";
          if (swept) bg = "#8B949E80";
          if (isCursor) bg = ORANGE;
          if (isHit) bg = RED;
          return (
            <span
              key={i}
              className="aspect-square rounded-sm transition-[background-color,opacity,transform] duration-500 motion-reduce:transition-none"
              style={{
                backgroundColor: bg,
                opacity: run && !inWin ? 0.12 : 1,
                transform: run && !inWin ? "scale(0.6)" : isHit ? "scale(1.25)" : "scale(1)",
                transitionDelay: run && !inWin ? `${i * 6}ms` : "0ms",
              }}
            />
          );
        })}
      </div>
      <p className={`${CAPTION} text-[#C9D1D9]`}>{status}</p>
    </div>
  );
}

/* ---- predict / blind: token sistem di samping tebakan penyerang ---- */

const TOKEN_ROWS = 7;

function TokenStream({
  variant,
  payload,
  result,
  token,
  run,
  mode,
}: VizProps & { mode: "predict" | "blind" }) {
  const bad = result ? result.outcome !== "neutralized" : false;
  const observe = mode === "blind" ? 0 : 3;
  const rows = useMemo(() => {
    const r = rng(hashStr(variant.id + payload.id));
    return Array.from({ length: TOKEN_ROWS }, () => ({ victim: hexOf(r, 12), other: hexOf(r, 12) }));
  }, [variant.id, payload.id]);
  const n = useTicker(token, run, 600, TOKEN_ROWS);

  let status = "Penyerang mencatat token yang keluar.";
  if (n > observe) {
    status =
      mode === "predict" && bad
        ? "Tebakan cocok terus. Ini bukan kebetulan, penyerang sudah tahu cara token berikutnya dibuat."
        : "Tebakan tidak pernah cocok.";
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[1fr_1fr_auto] gap-x-3 gap-y-1.5 font-mono text-xs">
        <span className={`${SMALL} font-sans`}>Token yang dibuat sistem</span>
        <span className={`${SMALL} font-sans`}>Tebakan penyerang</span>
        <span />
        {rows.map((row, i) => {
          const shown = i < n;
          const observing = i < observe;
          const hit = mode === "predict" && bad && !observing;
          const guess = observing ? "mengamati..." : hit ? row.victim : row.other;
          return (
            <div key={i} className="contents">
              <span
                className="rounded border border-[#30363D] bg-[#0D1117] px-2 py-1 text-[#C9D1D9] transition-all duration-500 motion-reduce:transition-none"
                style={{ opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(6px)" }}
              >
                {row.victim}
              </span>
              <span
                className="rounded border px-2 py-1 transition-all duration-500 motion-reduce:transition-none"
                style={{
                  opacity: shown ? 1 : 0,
                  transform: shown ? "none" : "translateY(6px)",
                  borderColor: observing ? "#30363D" : hit ? "#F8514966" : "#3FB95066",
                  backgroundColor: observing ? "#0D1117" : hit ? "#F8514918" : "#3FB95018",
                  color: observing ? "#8B949E" : hit ? "#FF7B72" : GREEN,
                }}
              >
                {guess}
              </span>
              <span
                className="flex items-center font-sans text-[11px] transition-opacity duration-500 motion-reduce:transition-none"
                style={{ opacity: shown && !observing ? 1 : 0, color: hit ? RED : GREEN }}
              >
                {hit ? "cocok" : "meleset"}
              </span>
            </div>
          );
        })}
      </div>
      <p className={`${CAPTION} text-[#C9D1D9]`}>{status}</p>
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

// LFSR Fibonacci, bit 0 = paling tidak signifikan. Pembaruan sama dengan kode yang ditampilkan.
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

// Memutar ulang pembangkit, beserta penyerang yang menyalin `bits` keluaran terakhirnya
// ke register tiruan. Pada LFSR sungguhan tiruannya persis. Pada pembangkit berbasis hash
// trik yang sama gagal, karena modelnya salah.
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
}: {
  values: (number | null)[];
  taps?: number[];
  cols: number;
}) {
  return (
    <div
      className="grid gap-[3px]"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {values.map((v, i) => (
        <span
          key={i}
          className="aspect-square rounded-[3px] transition-colors duration-150 motion-reduce:transition-none"
          style={{
            backgroundColor: v === null ? "#21262D" : v === 1 ? ORANGE : "#0D1117",
            border: v === 0 ? "1px solid #30363D" : "1px solid transparent",
            boxShadow: taps && taps.includes(i) ? "0 0 0 1.5px #58A6FF" : "none",
          }}
        />
      ))}
    </div>
  );
}

function LfsrView({ variant, payload, token, run }: VizProps) {
  const sim = useMemo(
    () => buildLfsrSim(variant.gen, variant.id + payload.id),
    [variant.gen, variant.id, payload.id],
  );
  const n = useTicker(token, run, sim.bits > 32 ? 70 : 150, sim.total);
  const cols = sim.bits > 32 ? 32 : sim.bits;

  const realCells: (number | null)[] = sim.hidden ? [] : (sim.real[n] ?? sim.real[0]);
  let cloneCells: (number | null)[];
  if (n >= sim.bits) cloneCells = sim.clones[n] ?? Array(sim.bits).fill(null);
  else cloneCells = Array.from({ length: sim.bits }, (_, i) => (i < n ? sim.outs[i + 1] : null));

  const stream = sim.outs.slice(1, n + 1).slice(-32);
  const marks: boolean[] = [];
  for (let t = sim.bits + 1; t <= n; t++) marks.push(sim.preds[t] === sim.outs[t]);
  const okCount = marks.filter(Boolean).length;

  let status = "Pembangkit berjalan satu langkah demi satu langkah.";
  if (n > 0 && n < sim.bits) status = "Penyerang mencatat bit keluaran dan mengisi register tiruannya.";
  if (n >= sim.bits && marks.length > 0) {
    status = sim.hidden
      ? `Register tiruan terkunci, tetapi hanya ${okCount} dari ${marks.length} prediksi yang cocok. Pembangkitnya bukan LFSR, jadi modelnya salah.`
      : `Register tiruan terkunci. ${okCount} dari ${marks.length} prediksi cocok, karena rumusnya linear dan bisa disalin.`;
  }
  const bad = !sim.hidden;

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>
          {sim.hidden
            ? "Pembangkit sebenarnya (keadaan internal tertutup)"
            : `Register pembangkit (${sim.bits} bit, kotak biru = titik umpan balik)`}
        </p>
        {sim.hidden ? (
          <div className="rounded border border-dashed border-[#30363D] bg-[#0D1117] px-3 py-2 font-mono text-xs text-[#8B949E]">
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
              key={`${n}-${i}`}
              className="flex h-5 w-4 items-center justify-center rounded-[3px] font-mono text-[10px]"
              style={{
                backgroundColor: b === 1 ? "#F0883E33" : "#0D1117",
                color: b === 1 ? ORANGE : "#8B949E",
                border: "1px solid #30363D",
              }}
            >
              {b}
            </span>
          ))}
        </div>
      </div>

      <div>
        <p className={`mb-1.5 ${SMALL}`}>
          Register tiruan penyerang{n >= sim.bits ? " (terkunci)" : ""}
        </p>
        <Cells values={cloneCells} cols={cols} />
      </div>

      {marks.length > 0 && (
        <div className="flex flex-wrap items-center gap-[3px]" aria-hidden="true">
          <span className={`mr-1 ${SMALL}`}>Prediksi:</span>
          {marks.slice(-20).map((ok, i) => (
            <span
              key={i}
              className="flex h-5 w-5 items-center justify-center rounded-[3px] text-[11px]"
              style={{ backgroundColor: ok ? "#F8514922" : "#3FB95022", color: ok ? RED : GREEN }}
            >
              {ok ? "✓" : "✗"}
            </span>
          ))}
        </div>
      )}
      <p
        className={CAPTION}
        style={{ color: n >= sim.bits && marks.length > 0 ? (bad ? "#FF7B72" : GREEN) : "#C9D1D9" }}
      >
        {status}
      </p>
    </div>
  );
}

/* ---- cycle: register pendek kehabisan keadaan lalu mengulang ---- */

const CYCLE_TICKS = 40;

function CycleView({ variant, token, run }: VizProps) {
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

  const n = useTicker(token, run, 70, CYCLE_TICKS);
  const bits = gen && gen.bits ? gen.bits : 256;
  const steps = period ? Math.round((period * n) / CYCLE_TICKS) : n * 250000000;
  const pct = period ? (n / CYCLE_TICKS) * 100 : 1.5;
  const done = period !== null && n >= CYCLE_TICKS;
  const seed = gen && gen.kind === "lfsr" ? gen.seed : "";

  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
          <span className="text-[#8B949E]">Langkah yang sudah dijalankan</span>
          <span className="font-mono text-[#E6EDF3]">{dots(steps)}</span>
        </div>
        <div className="h-3 overflow-hidden rounded bg-[#0D1117]">
          <div
            className="h-full rounded transition-[width,background-color] duration-100 motion-reduce:transition-none"
            style={{ width: `${pct}%`, backgroundColor: period ? (done ? RED : ORANGE) : GREEN }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-[#8B949E]" aria-hidden="true">
          <span>0</span>
          <span>{period ? `${dots(period)} langkah` : `2^${bits} langkah`}</span>
        </div>
      </div>
      <p className={CAPTION} style={{ color: done ? "#FF7B72" : period ? "#C9D1D9" : GREEN }}>
        {period
          ? done
            ? `Keadaan awal ${seed} muncul lagi setelah ${dots(period)} langkah. Urutan mulai berulang, jadi seluruh urutan bisa dipelajari dari satu siklus.`
            : "Register hanya punya sejumlah keadaan terbatas, jadi cepat atau lambat ia kembali ke keadaan awal."
          : `Siklusnya sekitar 2^${bits} langkah. Setelah ${dots(steps)} langkah pun belum ada tanda pengulangan, dan tidak akan pernah ada dalam waktu yang masuk akal.`}
      </p>
    </div>
  );
}

/* ---- rows: percobaan yang sama diulang, apakah hasilnya identik? ---- */

function RowsView({ result, token, run, L }: VizProps) {
  const tape = result?.tape;
  const seen = tape ? tape.seen : [];
  const n = useTicker(token, run, 450, seen.length + 2);
  if (!tape) return <p className="text-sm text-[#8B949E]">{L.noTape}</p>;

  const parts = seen.map((s) => {
    const i = s.indexOf(": ");
    return i >= 0 ? s.slice(i + 2) : s;
  });
  const identical = parts.every((p) => p === parts[0]);
  const bad = result ? result.outcome !== "neutralized" : false;
  const verdictShown = n > seen.length;
  const gotShown = n > seen.length + 1;

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>{L.seenLabel}</p>
        <div className="flex flex-col gap-1.5">
          {seen.map((s, i) => (
            <span
              key={i}
              className="min-w-0 max-w-full self-start break-all rounded border bg-[#0D1117] px-2 py-1 font-mono text-xs transition-all duration-500 motion-reduce:transition-none"
              style={{
                opacity: i < n ? 1 : 0,
                transform: i < n ? "none" : "translateX(-16px)",
                borderColor: verdictShown ? (identical ? "#F8514966" : "#3FB95066") : "#30363D",
                color: verdictShown ? (identical ? "#FF7B72" : GREEN) : "#C9D1D9",
              }}
            >
              {s}
            </span>
          ))}
        </div>
      </div>
      <p
        className={`${CAPTION} transition-opacity duration-500 motion-reduce:transition-none`}
        style={{ opacity: verdictShown ? 1 : 0, color: identical ? "#FF7B72" : GREEN }}
      >
        {identical ? "Hasilnya identik." : "Hasilnya berbeda."}
      </p>
      <div
        className="transition-opacity duration-500 motion-reduce:transition-none"
        style={{ opacity: gotShown ? 1 : 0 }}
      >
        <p className={`mb-1.5 ${SMALL}`}>{L.gotLabel}</p>
        <span
          className="inline-block max-w-full break-words rounded border px-2 py-1 font-mono text-xs"
          style={{
            borderColor: bad ? "#F8514966" : "#3FB95066",
            backgroundColor: bad ? "#F8514918" : "#3FB95018",
            color: bad ? "#FF7B72" : GREEN,
          }}
        >
          {tape.got}
        </span>
      </div>
    </div>
  );
}

/* ---- race: daftar kata yang sama melawan tiga cara menyimpan password ---- */

const WORDLIST = Math.pow(2, 20); // sekitar satu juta password umum
const LANES = [
  { id: "md5", label: "MD5 tanpa salt", rate: 1e10, color: RED },
  { id: "sha256", label: "SHA-256 tanpa salt", rate: 1e9, color: "#D29922" },
  { id: "argon2", label: "Argon2 dengan salt", rate: 100, color: GREEN },
];

function RaceView({ result, run }: VizProps) {
  const mine = result?.viz?.lane;
  return (
    <div className="space-y-3">
      <p className={SMALL}>
        Daftar yang sama berisi sekitar satu juta password umum dicoba ke tiga cara penyimpanan.
      </p>
      <div className="space-y-3">
        {LANES.map((l) => {
          const t = WORDLIST / l.rate;
          const ms = Math.round(700 + 520 * Math.log10(t / 1e-4));
          const isMine = mine === l.id;
          return (
            <div key={l.id}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                <span style={{ color: isMine ? ORANGE : "#8B949E" }}>
                  {l.label}
                  {isMine ? " (dipakai varian ini)" : ""}
                </span>
                <span
                  className="font-mono text-[#E6EDF3] transition-opacity duration-300 motion-reduce:transition-none"
                  style={{ opacity: run ? 1 : 0, transitionDelay: run ? `${ms}ms` : "0ms" }}
                >
                  {fmtTime(t)}
                </span>
              </div>
              <div
                className="h-3 overflow-hidden rounded bg-[#0D1117]"
                style={isMine ? { boxShadow: "0 0 0 1px #F0883E88" } : undefined}
              >
                <div
                  className="h-full rounded ease-out motion-reduce:transition-none"
                  style={{
                    width: run ? "100%" : "0%",
                    backgroundColor: l.color,
                    transitionProperty: "width",
                    transitionDuration: `${ms}ms`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <p className={`${CAPTION} text-[#C9D1D9]`}>
        Selisih waktunya diperlihatkan dalam skala logaritmik. Hash cepat selesai hampir seketika,
        sedangkan hashing adaptif dengan salt membuat tiap tebakan mahal.
      </p>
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
const PALETTE = ["#58A6FF", "#D29922", "#3FB950", "#F85149", "#BC8CFF", "#39C5CF", "#F0883E", "#8B949E"];

function BlocksView({ variant, payload, result, token, run }: VizProps) {
  const mode = result?.viz?.mode ?? "ecb";
  const bad = result ? result.outcome !== "neutralized" : false;
  const n = useTicker(token, run, 40, 64 + 6);
  const done = n >= 64;

  const cells = useMemo(() => {
    const out: { plain: boolean; color: string }[] = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const plain = LOCK[r][c] === "#";
        let color: string;
        if (mode === "gcm") color = PALETTE[hashStr(`${variant.id}${payload.id}${r}${c}`) % PALETTE.length];
        else if (mode === "xor") color = PALETTE[(hashStr(`${plain ? 1 : 0}:${c % 3}`) + 2) % PALETTE.length];
        else color = plain ? "#58A6FF" : "#D29922";
        out.push({ plain, color });
      }
    }
    return out;
  }, [mode, variant.id, payload.id]);

  const grid = (colored: boolean) => (
    <div
      className="grid w-full max-w-[9rem] gap-[2px]"
      style={{ gridTemplateColumns: "repeat(8, minmax(0, 1fr))" }}
      aria-hidden="true"
    >
      {cells.map((cell, i) => (
        <span
          key={i}
          className="aspect-square rounded-[2px] transition-colors duration-300 motion-reduce:transition-none"
          style={{
            backgroundColor: colored
              ? i < n
                ? cell.color
                : "#21262D"
              : cell.plain
                ? "#E6EDF3"
                : "#0D1117",
            border: colored || cell.plain ? "1px solid transparent" : "1px solid #30363D",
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
          {grid(false)}
        </div>
        <span className="text-[#8B949E]" aria-hidden="true">
          →
        </span>
        <div>
          <p className={`mb-1.5 ${SMALL}`}>Setelah dienkripsi</p>
          {grid(true)}
        </div>
      </div>
      <p
        className={`${CAPTION} transition-opacity duration-500 motion-reduce:transition-none`}
        style={{ opacity: done ? 1 : 0, color: bad ? "#FF7B72" : GREEN }}
      >
        {bad
          ? "Bentuk data asli masih terlihat, tanpa perlu kunci. Blok yang sama menghasilkan hasil yang sama."
          : "Tidak ada bentuk yang terlihat. Blok yang sama menghasilkan hasil yang berbeda."}
      </p>
    </div>
  );
}

/* ---- panel pembungkusnya ---- */

function VizPanel(props: VizProps & { onReplay: () => void }) {
  const { payload, result, L, onReplay } = props;
  const kind: VizKind = payload.viz ?? (result?.remaining !== undefined ? "window" : "rows");

  let body;
  if (!result) {
    body = <p className="text-sm text-[#8B949E]">{L.missing}</p>;
  } else if (kind === "predict" || kind === "blind") {
    body = <TokenStream {...props} mode={kind} />;
  } else if (kind === "lfsr") body = <LfsrView {...props} />;
  else if (kind === "cycle") body = <CycleView {...props} />;
  else if (kind === "race") body = <RaceView {...props} />;
  else if (kind === "blocks") body = <BlocksView {...props} />;
  else if (kind === "rows") body = <RowsView {...props} />;
  else body = <SeedWindow {...props} />;

  return (
    <div className="flex h-full flex-col rounded-lg border border-[#21262D] bg-[#161B22]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
        <span className="font-medium text-[#E6EDF3]">{L.vizTitle}</span>
        <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[#F85149]">
          {payload.id.toUpperCase()}
        </span>
        <span className="flex-1">{L.vizHint}</span>
        <button
          type="button"
          onClick={onReplay}
          className="rounded border border-[#21262D] px-3 py-2 text-xs text-[#8B949E] transition-colors hover:border-[#F0883E] hover:text-[#F0883E]"
        >
          Putar ulang
        </button>
      </div>
      {/* diberi key token agar pilihan baru dipasang ulang di keadaan awal */}
      <div key={props.token} className="flex flex-1 flex-col justify-center p-4">
        {body}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Entry point template                                                */
/* ------------------------------------------------------------------ */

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
          assembled={c.run}
          token={c.token}
          L={L}
        />
      )}
      renderRight={(c) => (
        <VizPanel
          variant={c.variant}
          payload={c.payload}
          result={c.result}
          token={c.token}
          run={c.run}
          L={L}
          onReplay={c.replay}
        />
      )}
    />
  );
}
