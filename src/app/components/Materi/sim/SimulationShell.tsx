"use client";

import { useReducer, useRef, useState, type ReactNode } from "react";
import "./fx.css";
import type { BasePayload, BaseVariant, Rule, ShellLabels, TourStep } from "./types";
import { AMBER, GREEN, OUTCOME, RED, TAG, type OutcomeStyle } from "./theme";
import { useSeenOnce } from "./hooks";
import { DangerBadge } from "../../../ui";

/* ------------------------------------------------------------------ */
/* Cangkang bersama semua template simulasi.                            */
/* Cangkang memegang SEMUA state dan kerangka. Template hanya           */
/* menyumbang dua slot: panel kanan dan (opsional) panel di bawah kode. */
/*                                                                      */
/* Isi file, dari atas ke bawah:                                        */
/*   1. Tipe untuk template                                             */
/*   2. State: satu reducer kecil                                       */
/*   3. Fungsi turunan murni (tanpa React)                              */
/*   4. Bagian tampilan, satu komponen per area layar                   */
/*   5. SimulationShell: merangkai semuanya                             */
/* ------------------------------------------------------------------ */

/* ---------------- 1. Tipe untuk template ---------------- */

export type SimBase = {
  payloads: BasePayload[];
  variants: BaseVariant[];
  tour?: TourStep[];
  rules?: Rule[];
};

// Apa yang diberikan cangkang kepada slot template.
export type SimCtx<C extends SimBase> = {
  variant: C["variants"][number];
  payload: C["payloads"][number];
  result: C["variants"][number]["results"][string];
  step: TourStep | null; // langkah pemandu yang sedang tampil, bila ada
  pickPayload: (id: string) => void;
  /* Kunci untuk memutar ulang animasi: pasang sebagai `key` pada elemen yang harus
     dipasang ulang (dan karena itu beranimasi lagi). animKey berubah saat implementasi
     atau skenario berganti; variantKey hanya saat implementasi berganti. Keduanya juga
     berubah saat "putar ulang" ditekan. */
  animKey: string;
  variantKey: string;
  replay: () => void;
};

type Props<C extends SimBase> = {
  config: C;
  labels: ShellLabels;
  controlsTitle: string;
  /** Kelas grid dua kolom, mis. "lg:items-stretch" atau "lg:items-start". */
  gridClass?: string;
  leftClass?: string;
  rightClass?: string;
  /** Tampilkan teks skenario dengan font monospace (payload mentah). */
  rawMono?: boolean;
  /** Dengan rawMono: patahkan di mana saja (payload tanpa spasi). */
  rawBreakAll?: boolean;
  renderBelow?: (ctx: SimCtx<C>) => ReactNode;
  renderRight: (ctx: SimCtx<C>) => ReactNode;
};

/* ---------------- 2. State ---------------- */

/* Satu sumber kebenaran untuk "apa yang sedang dilihat pelajar".
   Langkah pemandu menulis ke variantId dan focusId yang sama dengan pilihan manual,
   jadi keluar dari pemandu tidak perlu menyalin apa-apa: cukup tourStep jadi null. */
type View = {
  variantId: string;
  focusId: string | null; // null = otomatis (skenario pertama yang berujung buruk)
  tourStep: number | null; // null = pemandu tidak berjalan
  visited: string[]; // implementasi yang sudah dicoba, untuk mengisi matriks
  runKey: number; // naik tiap animasi harus diputar ulang
};

type Action =
  | { type: "variant"; id: string }
  | { type: "payload"; id: string }
  | { type: "step"; index: number; step: TourStep }
  | { type: "startTour"; step: TourStep }
  | { type: "endTour" }
  | { type: "replay" };

const withVisited = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);

function reducer(s: View, a: Action): View {
  switch (a.type) {
    case "variant":
      return { ...s, variantId: a.id, tourStep: null, visited: withVisited(s.visited, a.id) };
    case "payload":
      return { ...s, focusId: a.id, tourStep: null };
    case "step":
      return {
        ...s,
        tourStep: a.index,
        variantId: a.step.variant,
        focusId: a.step.focus ?? null,
        visited: withVisited(s.visited, a.step.variant),
      };
    case "startTour":
      return {
        ...s,
        tourStep: 0,
        variantId: a.step.variant,
        focusId: a.step.focus ?? null,
        visited: [a.step.variant],
        runKey: s.runKey + 1,
      };
    case "endTour":
      return { ...s, tourStep: null };
    case "replay":
      return { ...s, runKey: s.runKey + 1 };
  }
}

/* ---------------- 3. Fungsi turunan murni ---------------- */

// Skenario yang ditampilkan bila pelajar belum memilih: yang pertama berujung buruk,
// karena itu yang paling menarik. Kalau tidak ada, skenario pertama.
function pickAutoFocus(variant: BaseVariant, payloads: BasePayload[]): string {
  const bad = payloads.find((p) => {
    const r = variant.results[p.id];
    return r && r.outcome !== "neutralized";
  });
  return (bad ?? payloads[0]).id;
}

// Teks dan warna banner verdict, diturunkan dari hasil (tanpa data tambahan).
function scoreOf(variant: BaseVariant, payloads: BasePayload[], L: ShellLabels) {
  const known = payloads.filter((p) => variant.results[p.id]);
  const through = known.filter((p) => variant.results[p.id]?.outcome !== "neutralized").length;
  if (known.length === 0) return { text: "", color: AMBER };
  const color = through === 0 ? GREEN : through === known.length ? RED : AMBER;
  const template = through === 0 ? L.allSafe : L.someBad;
  return { text: template.replace("{n}", String(through)).replace("{total}", String(known.length)), color };
}

// Tiap baris kode ditandai berubah bila tidak ada di implementasi pertama (baseline).
function diffLines(variant: BaseVariant, baseline: BaseVariant) {
  const known = new Set(baseline.code.split("\n").map((l) => l.trim()));
  return variant.code.split("\n").map((text) => ({
    text,
    changed: variant.id !== baseline.id && text.trim() !== "" && !known.has(text.trim()),
  }));
}

/* ---------------- 4. Bagian tampilan ---------------- */

const navBtn =
  "rounded-md border px-3.5 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40";

function SectionLabel({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <p className="mb-2 text-sm font-medium text-fg">
      {children} {hint && <span className="font-normal text-muted">{hint}</span>}
    </p>
  );
}

function Controls({
  title,
  variants,
  activeId,
  canTour,
  onSelect,
  onStartTour,
}: {
  title: string;
  variants: BaseVariant[];
  activeId: string;
  canTour: boolean;
  onSelect: (id: string) => void;
  onStartTour: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="mb-2 text-sm font-medium text-fg">{title}</p>
        <div role="group" aria-label="Pilih implementasi" className="flex flex-wrap gap-2">
          {variants.map((v) => {
            const active = v.id === activeId;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(v.id)}
                className={`rounded-md border px-4 py-2.5 text-sm transition-colors ${
                  active
                    ? "border-accent bg-accent/10 font-medium text-accent"
                    : "border-line text-muted hover:border-muted hover:text-fg"
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </div>

      {canTour && (
        <button
          type="button"
          onClick={onStartTour}
          className="rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent/90"
        >
          Mulai pemandu
        </button>
      )}
    </div>
  );
}

// Pemandu: satu langkah bernarasi sekali tampil, maju-mundur manual.
function TourBar({
  steps,
  index,
  onGo,
  onExit,
}: {
  steps: TourStep[];
  index: number;
  onGo: (index: number) => void;
  onExit: () => void;
}) {
  const last = index >= steps.length - 1;
  return (
    <div role="status" className="rounded-lg border border-accent/40 bg-accent/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-xs font-medium text-accent">
            Pemandu · langkah {index + 1} dari {steps.length}
          </p>
          <p className="text-base leading-relaxed text-fg">{steps[index].caption}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onGo(index - 1)}
            className={`${navBtn} border-line text-fg-soft hover:border-muted`}
          >
            Kembali
          </button>
          <button
            type="button"
            onClick={() => (last ? onExit() : onGo(index + 1))}
            className={`${navBtn} border-accent bg-accent font-medium text-bg hover:bg-accent/90`}
          >
            {last ? "Selesai" : "Lanjut"}
          </button>
          <button
            type="button"
            onClick={onExit}
            className={`${navBtn} border-transparent text-muted hover:text-fg`}
          >
            Keluar
          </button>
        </div>
      </div>

      <div className="mt-4 flex gap-1.5" aria-hidden="true">
        {steps.map((_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded ${i <= index ? "bg-accent" : "bg-line"}`} />
        ))}
      </div>
    </div>
  );
}

function CodePanel({ variant, baseline }: { variant: BaseVariant; baseline: BaseVariant }) {
  const tag = TAG[variant.tag] ?? TAG.weak;
  const lines = diffLines(variant, baseline);
  const hasChanged = lines.some((l) => l.changed);

  return (
    <div
      className="overflow-hidden rounded-lg border border-line bg-surface"
      style={{ borderLeft: `4px solid ${tag.color}` }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-xs text-muted">
        <span className="font-medium text-fg">{variant.label}</span>
        {hasChanged && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-accent" />
            baris yang berubah dari kode awal
          </span>
        )}
      </div>
      <div className="py-3 font-mono text-[13px] leading-6 sm:text-sm">
        {lines.map((l, i) => (
          <div
            key={i}
            style={{ paddingInline: 16 }}
            className={`whitespace-pre-wrap break-words border-l-2 ${
              l.changed ? "border-accent bg-accent/10 text-fg" : "border-transparent text-fg-soft"
            }`}
          >
            {l.text === "" ? " " : l.text}
          </div>
        ))}
      </div>
    </div>
  );
}

// Verdict: pelajaran utama, selebar penuh.
function Verdict({ variant, score }: { variant: BaseVariant; score: { text: string; color: string } }) {
  const tag = TAG[variant.tag] ?? TAG.weak;
  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5 lg:flex-row lg:items-start lg:gap-8"
      style={{ borderLeft: `4px solid ${tag.color}` }}
    >
      <div className="flex flex-wrap items-center gap-3 lg:w-72 lg:shrink-0 lg:flex-col lg:items-start">
        <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${tag.cls}`}>{tag.label}</span>
        {score.text && (
          <span className="text-base font-semibold" style={{ color: score.color }}>
            {score.text}
          </span>
        )}
      </div>
      <p className="min-w-0 flex-1 text-base leading-relaxed text-fg">{variant.explanation}</p>
    </div>
  );
}

// Daftar skenario: ketuk untuk memfokuskan dan membuka latarnya.
function ScenarioList({
  payloads,
  variant,
  focusId,
  labels: L,
  rawMono,
  rawBreakAll,
  onPick,
}: {
  payloads: BasePayload[];
  variant: BaseVariant;
  focusId: string;
  labels: ShellLabels;
  rawMono: boolean;
  rawBreakAll: boolean;
  onPick: (id: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="min-w-0">
      <SectionLabel hint={L.listHint}>{L.list}</SectionLabel>
      <ul className="grid gap-2 lg:grid-cols-2 lg:items-start">
        {payloads.map((p) => {
          const res = variant.results[p.id];
          const o: OutcomeStyle | undefined = res ? OUTCOME[res.outcome] : undefined;
          const open = openId === p.id;
          return (
            <li
              key={p.id}
              className={`rounded-lg border bg-surface ${p.id === focusId ? "border-accent/50" : "border-line"}`}
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => {
                  onPick(p.id);
                  setOpenId(open ? null : p.id);
                }}
                className="flex w-full items-start gap-3 p-3.5 text-left"
              >
                <DangerBadge className="mt-0.5 shrink-0 text-xs">{p.id.toUpperCase()}</DangerBadge>
                {rawMono ? (
                  <code
                    className={`min-w-0 flex-1 font-mono text-sm text-accent ${
                      rawBreakAll ? "break-all" : "break-words"
                    }`}
                  >
                    {p.raw}
                  </code>
                ) : (
                  <span className="min-w-0 flex-1 break-words text-sm text-accent">{p.raw}</span>
                )}
                <span aria-hidden="true" className="shrink-0 text-base text-muted">
                  {open ? "−" : "+"}
                </span>
              </button>

              <div className="space-y-2 px-3.5 pb-3.5">
                {res && o ? (
                  <>
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${o.cls}`}
                    >
                      {res.label ?? o.label}
                    </span>
                    <p className="text-sm leading-relaxed text-fg-soft">{res.reason}</p>
                  </>
                ) : (
                  <p className="text-sm text-muted">{L.missing}</p>
                )}

                {open && (
                  <div className="border-t border-line pt-2">
                    <p className="mb-1 text-sm font-medium text-fg">{L.detail}</p>
                    <p className="text-sm leading-relaxed text-fg-soft">{p.explains}</p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Matriks perbandingan: terisi saat pelajar mencoba tiap implementasi.
function Matrix({
  payloads,
  variants,
  activeId,
  visited,
  labels: L,
  onSelect,
}: {
  payloads: BasePayload[];
  variants: BaseVariant[];
  activeId: string;
  visited: string[];
  labels: ShellLabels;
  onSelect: (id: string) => void;
}) {
  const cols = { gridTemplateColumns: `1fr repeat(${payloads.length}, 2rem)` };

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <div
          className="grid items-center gap-x-2 border-b border-line px-4 py-2 text-xs text-muted"
          style={cols}
        >
          <span>Implementasi</span>
          {payloads.map((p) => (
            <span key={p.id} className="text-center font-mono">
              {p.id.toUpperCase()}
            </span>
          ))}
        </div>
        {variants.map((v) => {
          const tried = visited.includes(v.id);
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === activeId}
              onClick={() => onSelect(v.id)}
              className={`grid w-full items-center gap-x-2 border-b border-line px-4 py-3 text-left text-sm transition-colors last:border-b-0 ${
                v.id === activeId ? "bg-accent/10 text-accent" : "text-fg-soft hover:bg-bg"
              }`}
              style={cols}
            >
              <span>{v.label}</span>
              {payloads.map((p) => {
                const r = v.results[p.id];
                const o: OutcomeStyle | undefined = r ? OUTCOME[r.outcome] : undefined;
                return (
                  <span key={p.id} className="flex justify-center">
                    {tried && o ? (
                      <>
                        <span className="inline-block h-3.5 w-3.5 rounded-full" style={{ background: o.color }} />
                        <span className="sr-only">{r?.label ?? o.label}</span>
                      </>
                    ) : (
                      <span className="text-muted">{tried ? "–" : "?"}</span>
                    )}
                  </span>
                );
              })}
            </button>
          );
        })}
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-danger" />
          {L.legendBad}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-ok" />
          {L.legendGood}
        </span>
      </p>
    </div>
  );
}

// Aturan untuk developer, masing-masing ditautkan ke implementasi yang membuktikannya.
function Rules({
  rules,
  variants,
  onProof,
}: {
  rules: Rule[];
  variants: BaseVariant[];
  onProof: (id: string) => void;
}) {
  return (
    <div className="grid gap-3">
      {rules.map((r, i) => {
        const proof = variants.find((v) => v.id === r.proof);
        return (
          <div key={i} className="flex gap-3 rounded-lg border border-line bg-surface p-4">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 font-mono text-xs text-accent">
              {i + 1}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">{r.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-fg-soft">{r.text}</p>
              {proof && (
                <button
                  type="button"
                  onClick={() => onProof(proof.id)}
                  className="mt-3 rounded border border-line px-3 py-2 text-xs text-accent transition-colors hover:border-accent"
                >
                  Lihat buktinya: {proof.label}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Bagian sekunder dilipat dengan elemen HTML bawaan, jadi tanpa state.
function Fold({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <details className="group rounded-lg border border-line bg-surface/40">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-fg">
        <span>
          {title} {hint && <span className="font-normal text-muted">{hint}</span>}
        </span>
        <span aria-hidden="true" className="text-muted group-open:hidden">
          +
        </span>
        <span aria-hidden="true" className="hidden text-muted group-open:inline">
          −
        </span>
      </summary>
      <div className="p-4 pt-1">{children}</div>
    </details>
  );
}

/* Bingkai panel visualisasi yang dipakai bersama oleh template: judul, label skenario,
   tombol "Putar ulang", dan badan yang dipasang ulang (key) tiap animKey berubah. */
export function VizFrame({
  title,
  hint,
  payloadId,
  animKey,
  onReplay,
  centered = false,
  children,
}: {
  title: string;
  hint?: ReactNode;
  payloadId: string;
  animKey: string;
  onReplay: () => void;
  /** Pusatkan badan secara vertikal. */
  centered?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted">
        <span className="font-medium text-fg">{title}</span>
        <DangerBadge>{payloadId.toUpperCase()}</DangerBadge>
        <span className="flex-1">{hint}</span>
        <button
          type="button"
          onClick={onReplay}
          className="rounded border border-line px-3 py-2 text-xs text-muted transition-colors hover:border-accent hover:text-accent"
        >
          Putar ulang
        </button>
      </div>
      <div key={animKey} className={`flex flex-1 flex-col p-4 ${centered ? "justify-center" : ""}`}>
        {children}
      </div>
    </div>
  );
}

/* ---------------- 5. SimulationShell ---------------- */

export default function SimulationShell<C extends SimBase>({
  config,
  labels: L,
  controlsTitle,
  gridClass = "lg:items-start",
  leftClass = "",
  rightClass = "",
  rawMono = false,
  rawBreakAll = false,
  renderBelow,
  renderRight,
}: Props<C>) {
  const { payloads, variants } = config;

  // Hanya simpan langkah pemandu / aturan yang menunjuk sesuatu yang ada.
  const tour = (config.tour ?? []).filter(
    (s) =>
      variants.some((v) => v.id === s.variant) && (!s.focus || payloads.some((p) => p.id === s.focus)),
  );
  const rules = (config.rules ?? []).filter((r) => variants.some((v) => v.id === r.proof));

  const [view, dispatch] = useReducer(reducer, {
    variantId: variants[0].id,
    focusId: null,
    tourStep: null,
    visited: [variants[0].id],
    runKey: 0,
  });
  const gridRef = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useSeenOnce(gridRef);

  const step = view.tourStep !== null ? (tour[view.tourStep] ?? null) : null;
  const variant = variants.find((v) => v.id === view.variantId) ?? variants[0];
  const focusId =
    view.focusId && payloads.some((p) => p.id === view.focusId)
      ? view.focusId
      : pickAutoFocus(variant, payloads);
  const focus = payloads.find((p) => p.id === focusId) ?? payloads[0];
  const score = scoreOf(variant, payloads, L);

  const variantKey = `${variant.id}:${view.runKey}`;

  const ctx: SimCtx<C> = {
    variant: variant as C["variants"][number],
    payload: focus as C["payloads"][number],
    result: variant.results[focus.id] as SimCtx<C>["result"],
    step,
    pickPayload: (id) => dispatch({ type: "payload", id }),
    animKey: `${variantKey}:${focus.id}`,
    variantKey,
    replay: () => dispatch({ type: "replay" }),
  };
  const below = renderBelow?.(ctx);

  function startTour() {
    setSeen(true);
    dispatch({ type: "startTour", step: tour[0] });
  }
  const selectVariant = (id: string) => dispatch({ type: "variant", id });

  return (
    <section
      aria-label="Simulasi interaktif"
      className="my-10 space-y-6 lg:relative lg:left-1/2 lg:w-[min(68rem,calc(100vw_-_4rem))] lg:-translate-x-1/2"
    >
      <Controls
        title={controlsTitle}
        variants={variants}
        activeId={variant.id}
        canTour={tour.length > 0 && !step}
        onSelect={selectVariant}
        onStartTour={startTour}
      />

      {step && view.tourStep !== null && (
        <TourBar
          steps={tour}
          index={view.tourStep}
          onGo={(index) => dispatch({ type: "step", index, step: tour[index] })}
          onExit={() => dispatch({ type: "endTour" })}
        />
      )}

      {/* Kode + panel bawah (kiri)  |  panel utama (kanan) */}
      <div ref={gridRef} className={`grid gap-6 lg:grid-cols-2 ${gridClass} ${seen ? "" : "fx-wait"}`}>
        <div className={`flex min-w-0 flex-col gap-6 ${leftClass}`}>
          <CodePanel variant={variant} baseline={variants[0]} />
          {below ? <div className="min-h-0 flex-1">{below}</div> : null}
        </div>

        <div className={`min-w-0 ${rightClass}`}>{renderRight(ctx)}</div>
      </div>

      <Verdict variant={variant} score={score} />

      <ScenarioList
        payloads={payloads}
        variant={variant}
        focusId={focus.id}
        labels={L}
        rawMono={rawMono}
        rawBreakAll={rawBreakAll}
        onPick={ctx.pickPayload}
      />

      <div className="space-y-3">
        <Fold title="Perbandingan implementasi" hint="(terisi saat kamu mencoba tiap pilihan)">
          <Matrix
            payloads={payloads}
            variants={variants}
            activeId={variant.id}
            visited={view.visited}
            labels={L}
            onSelect={selectVariant}
          />
        </Fold>
        {rules.length > 0 && (
          <Fold title="Aturan untuk developer">
            <Rules rules={rules} variants={variants} onProof={selectVariant} />
          </Fold>
        )}
      </div>
    </section>
  );
}
