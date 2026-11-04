"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BasePayload, BaseVariant, Rule, ShellLabels, TourStep } from "./types";
import { GREEN, OUTCOME, RED, TAG, AMBER, type OutcomeStyle } from "./theme";
import { useArrived } from "./hooks";

/* ------------------------------------------------------------------ */
/* Cangkang bersama semua template simulasi.                            */
/* Cangkang memegang SEMUA state dan kerangka (pemilih implementasi,    */
/* pemandu, panel kode, verdict, matriks, daftar skenario, aturan).     */
/* Template hanya menyumbang dua slot: panel kanan dan (opsional) panel */
/* di bawah kode.                                                       */
/* ------------------------------------------------------------------ */

const STEP_MS = 9000; // autoplay: berapa lama pemandu berhenti di tiap langkah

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
  token: string; // berganti saat implementasi, skenario, atau "putar ulang" berubah
  run: boolean; // true begitu animasi boleh jalan untuk token ini
  seen: boolean; // true begitu simulasi pernah terlihat di layar
  runKey: number;
  replay: () => void;
  step: TourStep | null;
  tourStep: number | null;
  focusId: string;
  pickPayload: (id: string) => void;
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

const navBtn =
  "rounded-md border px-3.5 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40";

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
  const tour = useMemo(
    () =>
      (config.tour ?? []).filter(
        (s) =>
          variants.some((v) => v.id === s.variant) &&
          (!s.focus || payloads.some((p) => p.id === s.focus)),
      ),
    [config.tour, variants, payloads],
  );
  const rules = (config.rules ?? []).filter((r) => variants.some((v) => v.id === r.proof));

  const [variantId, setVariantId] = useState(variants[0].id);
  const [visited, setVisited] = useState<Set<string>>(() => new Set([variants[0].id]));
  const [pinned, setPinned] = useState<string | null>(null);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [autoplay, setAutoplay] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [seen, setSeen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const animRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Selama pemandu berjalan, langkah saat ini yang menentukan tampilan.
  const step = tourStep !== null ? (tour[tourStep] ?? null) : null;
  const activeVariantId = step ? step.variant : variantId;
  const pinnedId = step ? (step.focus ?? null) : pinned;
  const variant = variants.find((v) => v.id === activeVariantId) ?? variants[0];

  function leaveTour() {
    if (step) {
      setVariantId(step.variant);
      setPinned(step.focus ?? null);
    }
    setTourStep(null);
    setAutoplay(false);
  }

  function selectVariant(id: string) {
    setPinned(pinnedId); // pertahankan skenario yang sedang difokuskan
    setTourStep(null);
    setAutoplay(false);
    setVariantId(id);
    setVisited((prev) => new Set(prev).add(id));
  }

  function pickPayload(id: string) {
    if (step) {
      setVariantId(step.variant);
      setTourStep(null);
      setAutoplay(false);
    }
    setPinned(id);
  }

  function goStep(i: number) {
    const s = tour[i];
    if (!s) return;
    setTourStep(i);
    setVisited((prev) => new Set(prev).add(s.variant));
  }

  function startTour() {
    setSeen(true);
    setVisited(new Set([tour[0].variant]));
    setRunKey((k) => k + 1);
    setTourStep(0);
  }

  // Autoplay: maju tiap STEP_MS, berhenti di langkah terakhir.
  useEffect(() => {
    if (tourStep === null || !autoplay) return;
    const t = setTimeout(() => {
      if (tourStep >= tour.length - 1) {
        setAutoplay(false);
        return;
      }
      const next = tourStep + 1;
      setTourStep(next);
      setVisited((prev) => new Set(prev).add(tour[next].variant));
    }, STEP_MS);
    return () => clearTimeout(t);
  }, [tourStep, autoplay, tour]);

  // Bilah kemajuan untuk satu langkah autoplay.
  useEffect(() => {
    if (tourStep === null || !autoplay) return;
    const el = barRef.current;
    if (!el || typeof el.animate !== "function") return;
    const anim = el.animate([{ width: "0%" }, { width: "100%" }], {
      duration: STEP_MS,
      easing: "linear",
      fill: "forwards",
    });
    return () => anim.cancel();
  }, [tourStep, autoplay]);

  // Animasi pertama baru mulai saat pelajar menggulir simulasi ke layar.
  // threshold 0 + margin bawah: aman untuk panel yang lebih tinggi dari layar,
  // yang tidak akan pernah mencapai ambang rasio seperti 0,5.
  useEffect(() => {
    const el = animRef.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  const tag = TAG[variant.tag] ?? TAG.weak;

  // Skenario yang ditampilkan: yang dipilih (atau milik pemandu), kalau tidak
  // skenario pertama yang berujung buruk, karena itu yang paling menarik.
  const autoFocusId =
    payloads.find((p) => {
      const r = variant.results[p.id];
      return r && r.outcome !== "neutralized";
    })?.id ?? payloads[0].id;
  const focusId = pinnedId && payloads.some((p) => p.id === pinnedId) ? pinnedId : autoFocusId;
  const focusPayload = payloads.find((p) => p.id === focusId) ?? payloads[0];
  const focusResult = variant.results[focusPayload.id];

  // Kedua panel diputar ulang saat implementasi atau skenario berganti.
  const token = `${variant.id}:${focusId}:${runKey}`;
  const run = useArrived(token, seen);

  // Skor untuk banner verdict, diturunkan dari hasil (tanpa data tambahan).
  const known = payloads.filter((p) => variant.results[p.id]);
  const through = known.filter((p) => variant.results[p.id]?.outcome !== "neutralized").length;
  const scoreColor = through === 0 ? GREEN : through === known.length ? RED : AMBER;
  const scoreText =
    known.length === 0
      ? ""
      : (through === 0 ? L.allSafe : L.someBad)
          .replace("{n}", String(through))
          .replace("{total}", String(known.length));

  // Sorot baris yang berbeda dari kode implementasi pertama (baseline).
  const baseLines = new Set(variants[0].code.split("\n").map((l) => l.trim()));
  const codeLines = variant.code.split("\n").map((text) => ({
    text,
    changed: variant.id !== variants[0].id && text.trim() !== "" && !baseLines.has(text.trim()),
  }));
  const hasChanged = codeLines.some((l) => l.changed);

  const matrixCols = { gridTemplateColumns: `1fr repeat(${payloads.length}, 2rem)` };

  const ctx: SimCtx<C> = {
    variant: variant as C["variants"][number],
    payload: focusPayload as C["payloads"][number],
    result: focusResult as SimCtx<C>["result"],
    token,
    run,
    seen,
    runKey,
    replay: () => setRunKey((k) => k + 1),
    step,
    tourStep,
    focusId,
    pickPayload,
  };
  const below = renderBelow?.(ctx);

  return (
    <section
      aria-label="Simulasi interaktif"
      className="my-10 space-y-6 lg:relative lg:left-1/2 lg:w-[min(68rem,calc(100vw_-_4rem))] lg:-translate-x-1/2"
    >
      {/* Kontrol: pemilih implementasi + tombol mulai pemandu */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 text-sm font-medium text-[#E6EDF3]">{controlsTitle}</p>
          <div role="group" aria-label="Pilih implementasi" className="flex flex-wrap gap-2">
            {variants.map((v) => {
              const active = v.id === variant.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectVariant(v.id)}
                  className={`rounded-md border px-4 py-2.5 text-sm transition-colors ${
                    active
                      ? "border-[#F0883E] bg-[#F0883E]/10 font-medium text-[#F0883E]"
                      : "border-[#21262D] text-[#8B949E] hover:border-[#8B949E] hover:text-[#E6EDF3]"
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>

        {tour.length > 0 && !step && (
          <button
            type="button"
            onClick={startTour}
            className="rounded-md bg-[#F0883E] px-4 py-2.5 text-sm font-medium text-[#0D1117] transition-colors hover:bg-[#F0883E]/90"
          >
            Mulai pemandu
          </button>
        )}
      </div>

      {/* Pemandu: satu langkah bernarasi sekali tampil */}
      {step && tourStep !== null && (
        <div role="status" className="rounded-lg border border-[#F0883E]/40 bg-[#F0883E]/5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-medium text-[#F0883E]">
                Pemandu · langkah {tourStep + 1} dari {tour.length}
              </p>
              <p className="text-base leading-relaxed text-[#E6EDF3]">{step.caption}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={tourStep === 0}
                onClick={() => goStep(tourStep - 1)}
                className={`${navBtn} border-[#21262D] text-[#C9D1D9] hover:border-[#8B949E]`}
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={() => (tourStep >= tour.length - 1 ? leaveTour() : goStep(tourStep + 1))}
                className={`${navBtn} border-[#F0883E] bg-[#F0883E] font-medium text-[#0D1117] hover:bg-[#F0883E]/90`}
              >
                {tourStep >= tour.length - 1 ? "Selesai" : "Lanjut"}
              </button>
              <button
                type="button"
                aria-pressed={autoplay}
                onClick={() => setAutoplay((a) => !a)}
                className={`${navBtn} ${
                  autoplay
                    ? "border-[#F0883E] text-[#F0883E]"
                    : "border-[#21262D] text-[#8B949E] hover:border-[#8B949E]"
                }`}
              >
                Otomatis
              </button>
              <button
                type="button"
                onClick={leaveTour}
                className={`${navBtn} border-transparent text-[#8B949E] hover:text-[#E6EDF3]`}
              >
                Keluar
              </button>
            </div>
          </div>

          <div className="mt-4 flex gap-1.5" aria-hidden="true">
            {tour.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded ${i <= tourStep ? "bg-[#F0883E]" : "bg-[#21262D]"}`}
              />
            ))}
          </div>
          {autoplay && (
            <div className="mt-1.5 h-0.5 overflow-hidden rounded bg-[#21262D]" aria-hidden="true">
              <div ref={barRef} key={tourStep} className="h-full w-0 bg-[#F0883E]/70" />
            </div>
          )}
        </div>
      )}

      {/* Kode + panel bawah (kiri)  |  panel utama (kanan) */}
      <div className={`grid gap-6 lg:grid-cols-2 ${gridClass}`}>
        <div className={`flex min-w-0 flex-col gap-6 ${leftClass}`}>
          <div
            className="overflow-hidden rounded-lg border border-[#21262D] bg-[#161B22]"
            style={{ borderLeft: `4px solid ${tag.color}` }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
              <span className="font-medium text-[#E6EDF3]">{variant.label}</span>
              {hasChanged && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#F0883E]" />
                  baris yang berubah dari kode awal
                </span>
              )}
            </div>
            <div className="py-3 font-mono text-[13px] leading-6 sm:text-sm">
              {codeLines.map((l, i) => (
                <div
                  key={i}
                  style={{ paddingInline: 16 }}
                  className={`whitespace-pre-wrap break-words border-l-2 ${
                    l.changed
                      ? "border-[#F0883E] bg-[#F0883E]/10 text-[#E6EDF3]"
                      : "border-transparent text-[#C9D1D9]"
                  }`}
                >
                  {l.text === "" ? " " : l.text}
                </div>
              ))}
            </div>
          </div>

          {below ? <div className="min-h-0 flex-1">{below}</div> : null}
        </div>

        <div ref={animRef} className={`min-w-0 ${rightClass}`}>
          {renderRight(ctx)}
        </div>
      </div>

      {/* Verdict: pelajaran utama, selebar penuh */}
      <div
        aria-live="polite"
        className="flex flex-col gap-4 rounded-lg border border-[#21262D] bg-[#161B22] p-5 lg:flex-row lg:items-start lg:gap-8"
        style={{ borderLeft: `4px solid ${tag.color}` }}
      >
        <div className="flex flex-wrap items-center gap-3 lg:w-72 lg:shrink-0 lg:flex-col lg:items-start">
          <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${tag.cls}`}>
            {tag.label}
          </span>
          {scoreText && (
            <span className="text-base font-semibold" style={{ color: scoreColor }}>
              {scoreText}
            </span>
          )}
        </div>
        <p className="min-w-0 flex-1 text-base leading-relaxed text-[#E6EDF3]">{variant.explanation}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start">
        {/* Matriks perbandingan: terisi saat pelajar mencoba tiap implementasi */}
        <div className="min-w-0 lg:col-start-1">
          <p className="mb-2 text-sm font-medium text-[#E6EDF3]">
            Perbandingan implementasi{" "}
            <span className="font-normal text-[#8B949E]">(terisi saat kamu mencoba tiap pilihan)</span>
          </p>
          <div className="overflow-hidden rounded-lg border border-[#21262D] bg-[#161B22]">
            <div
              className="grid items-center gap-x-2 border-b border-[#21262D] px-4 py-2 text-xs text-[#8B949E]"
              style={matrixCols}
            >
              <span>Implementasi</span>
              {payloads.map((p) => (
                <span key={p.id} className="text-center font-mono">
                  {p.id.toUpperCase()}
                </span>
              ))}
            </div>
            {variants.map((v) => {
              const active = v.id === variant.id;
              const tried = visited.has(v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectVariant(v.id)}
                  className={`grid w-full items-center gap-x-2 border-b border-[#21262D] px-4 py-3 text-left text-sm transition-colors last:border-b-0 ${
                    active ? "bg-[#F0883E]/10 text-[#F0883E]" : "text-[#C9D1D9] hover:bg-[#0D1117]"
                  }`}
                  style={matrixCols}
                >
                  <span>{v.label}</span>
                  {payloads.map((p) => {
                    const r = v.results[p.id];
                    const o: OutcomeStyle | undefined = r ? OUTCOME[r.outcome] : undefined;
                    return (
                      <span key={p.id} className="flex justify-center">
                        {tried && o ? (
                          <>
                            <span
                              className="inline-block h-3.5 w-3.5 rounded-full"
                              style={{ background: o.color }}
                            />
                            <span className="sr-only">{r?.label ?? o.label}</span>
                          </>
                        ) : (
                          <span className="text-[#8B949E]">{tried ? "–" : "?"}</span>
                        )}
                      </span>
                    );
                  })}
                </button>
              );
            })}
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8B949E]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#F85149]" />
              {L.legendBad}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#3FB950]" />
              {L.legendGood}
            </span>
          </p>
        </div>

        {/* Skenario: ketuk untuk memfokuskan dan melihat latarnya */}
        <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <p className="mb-2 text-sm font-medium text-[#E6EDF3]">
            {L.list} <span className="font-normal text-[#8B949E]">{L.listHint}</span>
          </p>
          <ul className="space-y-2">
            {payloads.map((p) => {
              const res = variant.results[p.id];
              const o: OutcomeStyle | undefined = res ? OUTCOME[res.outcome] : undefined;
              const open = openId === p.id;
              const focused = p.id === focusId;
              return (
                <li
                  key={p.id}
                  className={`rounded-lg border bg-[#161B22] ${
                    focused ? "border-[#F0883E]/50" : "border-[#21262D]"
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => {
                      pickPayload(p.id);
                      setOpenId(open ? null : p.id);
                    }}
                    className="flex w-full items-start gap-3 p-3.5 text-left"
                  >
                    <span className="mt-0.5 shrink-0 rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-xs text-[#F85149]">
                      {p.id.toUpperCase()}
                    </span>
                    {rawMono ? (
                      <code
                        className={`min-w-0 flex-1 font-mono text-sm text-[#F0883E] ${
                          rawBreakAll ? "break-all" : "break-words"
                        }`}
                      >
                        {p.raw}
                      </code>
                    ) : (
                      <span className="min-w-0 flex-1 break-words text-sm text-[#F0883E]">{p.raw}</span>
                    )}
                    <span aria-hidden="true" className="shrink-0 text-base text-[#8B949E]">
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
                        <p className="text-sm leading-relaxed text-[#C9D1D9]">{res.reason}</p>
                      </>
                    ) : (
                      <p className="text-sm text-[#8B949E]">{L.missing}</p>
                    )}

                    {open && (
                      <div className="border-t border-[#21262D] pt-2">
                        <p className="mb-1 text-sm font-medium text-[#E6EDF3]">{L.detail}</p>
                        <p className="text-sm leading-relaxed text-[#C9D1D9]">{p.explains}</p>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Aturan untuk developer, masing-masing ditautkan ke buktinya */}
        {rules.length > 0 && (
          <div className="min-w-0 lg:col-start-1">
            <p className="mb-2 text-sm font-medium text-[#E6EDF3]">Aturan untuk developer</p>
            <div className="grid gap-3">
              {rules.map((r, i) => {
                const proof = variants.find((v) => v.id === r.proof);
                return (
                  <div
                    key={i}
                    className="flex gap-3 rounded-lg border border-[#21262D] bg-[#161B22] p-4"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F0883E]/15 font-mono text-xs text-[#F0883E]">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#E6EDF3]">{r.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-[#C9D1D9]">{r.text}</p>
                      {proof && (
                        <button
                          type="button"
                          onClick={() => selectVariant(proof.id)}
                          className="mt-3 rounded border border-[#21262D] px-3 py-2 text-xs text-[#F0883E] transition-colors hover:border-[#F0883E]"
                        >
                          Lihat buktinya: {proof.label}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
