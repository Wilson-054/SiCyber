"use client";

import { useEffect, useState } from "react";
import SimulationShell, { type SimCtx } from "../SimulationShell";
import { prefersReducedMotion } from "../hooks";
import { OUTCOME } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";

/* ------------------------------------------------------------------ */
/* Template "logfile": file log tiruan tempat teks penyerang terlihat. */
/* ------------------------------------------------------------------ */

type Part = { t: string; src: "app" | "user" };
type LogLine = { parts: Part[]; forged?: boolean; note?: string };
// Yang ditampilkan viewer log web. raw = browser menafsirkan, encoded = teks biasa.
type Viewer = { mode: "raw" | "encoded"; prefix?: string; text: string; live?: string };
type LogResult = BaseResult & {
  lines: LogLine[];
  viewer?: Viewer;
};
type Variant = {
  id: string;
  tag: Tag;
  label: string;
  // Teks pendek opsional untuk lencana filter di node logger.
  // Bila kosong dipakai `label` (untuk varian yang bukan "vulnerable").
  filter?: string;
  code: string;
  explanation: string;
  results: Record<string, LogResult | undefined>;
};

const DEFAULT_LABELS = {
  file: "Isi file log",
  list: "Input penyerang",
  listHint: "(ketuk untuk detail)",
  detail: "Cara kerja input",
  allSafe: "Semua {total} input tidak merusak log",
  someBad: "{n} dari {total} input berhasil merusak log",
  legendBad: "log rusak atau menyesatkan",
  legendGood: "log tetap utuh",
  missing: "Hasil untuk input ini belum tersedia di implementasi ini.",
};
type Labels = Partial<typeof DEFAULT_LABELS>;

export type LogConfig = {
  payloads: BasePayload[];
  variants: Variant[];
  tour?: TourStep[];
  rules?: Rule[];
  labels?: Labels;
};

/* ------------------------------------------------------------------ */
/* Fase animasi, dipakai bersama oleh strip pipeline dan baris log     */
/* supaya paket tampak tiba sebelum baris-barisnya muncul.             */
/*   0 paket menunggu di input                                         */
/*   1 paket menuju logger                                             */
/*   2 di logger: lencana filter, pecah atau dipotong                  */
/*   3 paket menuju file log                                           */
/*   4 di file: baris-baris muncul                                     */
/*   5 loncat ke web viewer (hanya bila hasilnya punya viewer)         */
/* Token baru mulai lagi dari fase 0.                                  */
/* ------------------------------------------------------------------ */
function usePipelinePhase(token: string, enabled: boolean, lineCount: number, hasViewer: boolean) {
  const [state, setState] = useState({ token: "", phase: 0 });
  useEffect(() => {
    if (!enabled) return;
    if (prefersReducedMotion()) {
      setState({ token, phase: hasViewer ? 5 : 4 });
      return;
    }
    const at = [50, 950, 1900, 2700]; // kapan fase 1..4 mulai
    const timers = at.map((ms, i) => setTimeout(() => setState({ token, phase: i + 1 }), ms));
    if (hasViewer) {
      timers.push(setTimeout(() => setState({ token, phase: 5 }), 2700 + lineCount * 500 + 700));
    }
    return () => timers.forEach(clearTimeout);
  }, [token, enabled, lineCount, hasViewer]);
  return enabled && state.token === token ? state.phase : 0;
}

const CHIP = "rounded bg-[#F85149]/20 px-0.5 text-[#FF7B72]";

/* ------------------------------------------------------------------ */
/* Strip pipeline: input -> logger -> file log -> web viewer           */
/* ------------------------------------------------------------------ */
const NODE_X = [12.5, 37.5, 62.5, 87.5]; // pusat node, % lebar strip

function PipelineStrip({
  raw,
  res,
  variant,
  phase,
  truth,
}: {
  raw: string;
  res: LogResult | undefined;
  variant: Variant;
  phase: number;
  truth: boolean;
}) {
  const lines = res?.lines ?? [];
  const forged = lines.filter((l) => l.forged);
  const bad = !!res && res.outcome !== "neutralized";
  const longInput = lines.some((l) => !!l.note);
  const hasViewer = !!res?.viewer;
  const filterLabel = variant.tag === "vulnerable" ? null : (variant.filter ?? variant.label);
  const mainParts = lines[0]?.parts ?? [];

  const packetX =
    phase >= 5 && hasViewer ? NODE_X[3] : phase >= 3 ? NODE_X[2] : phase >= 1 ? NODE_X[1] : NODE_X[0];
  const forgedX = phase >= 3 ? NODE_X[2] : NODE_X[1];
  const progress = ((packetX - NODE_X[0]) / (NODE_X[3] - NODE_X[0])) * 100;

  const active = [
    phase <= 1,
    phase === 2,
    phase >= 4 && !(phase >= 5 && hasViewer),
    phase >= 5 && hasViewer,
  ];

  const move = "transition-[left] duration-[800ms] ease-in-out motion-reduce:transition-none";
  const fade = "transition-opacity duration-500 motion-reduce:transition-none";
  const nodeBase =
    "flex min-h-[5rem] min-w-0 flex-col items-center gap-1 rounded-md border bg-[#0D1117] px-1 py-2 text-center transition-colors duration-300 motion-reduce:transition-none";
  const nodeCls = (i: number) =>
    `${nodeBase} ${active[i] ? "border-[#F0883E]/70" : "border-[#21262D]"}`;

  return (
    <div className="rounded-lg border border-[#21262D] bg-[#161B22] p-3" aria-hidden="true">
      <p className="mb-2 text-xs font-medium text-[#8B949E]">Perjalanan input sampai ke log</p>

      {/* Lintasan: garis, kemajuan, paket */}
      <div className="relative h-[3.25rem]">
        <div
          className="absolute top-3 h-px bg-[#21262D]"
          style={{ left: `${NODE_X[0]}%`, right: `${100 - NODE_X[3]}%` }}
        />
        <div
          className="absolute top-3 h-px bg-[#F0883E] transition-[width] duration-[800ms] ease-in-out motion-reduce:transition-none"
          style={{ left: `${NODE_X[0]}%`, width: `${progress * 0.75}%` }}
        />
        {NODE_X.map((x, i) => (
          <span
            key={i}
            className="absolute top-3 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-300"
            style={{ left: `${x}%`, background: packetX >= x ? "#F0883E" : "#21262D" }}
          />
        ))}

        {/* Paket utama */}
        <div className={`absolute top-0 -translate-x-1/2 ${move}`} style={{ left: `${packetX}%` }}>
          {phase < 2 ? (
            <span
              className="block truncate rounded border border-[#F85149]/50 bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[10px] leading-4 text-[#FF7B72]"
              style={{ maxWidth: longInput ? "9rem" : "6rem" }}
            >
              {raw}
            </span>
          ) : (
            <span
              className="flex items-center overflow-hidden rounded border border-[#30363D] bg-[#0D1117] px-1 py-0.5 font-mono text-[10px] leading-4 text-[#8B949E]"
              style={{ maxWidth: longInput && bad ? "10rem" : "7rem" }}
            >
              {mainParts.map((p, k) =>
                p.src === "user" ? (
                  <span key={k} className={`max-w-[5rem] truncate ${truth ? CHIP : "text-[#C9D1D9]"}`}>
                    {p.t}
                  </span>
                ) : (
                  <span key={k} className="max-w-[2.5rem] shrink-0 truncate">
                    {p.t}
                  </span>
                ),
              )}
              {longInput && !bad && <span className="ml-1 shrink-0 text-[#3FB950]">✂</span>}
            </span>
          )}
        </div>

        {/* Paket tambahan: baris palsu yang keluar dari logger */}
        {forged.map((l, i) => (
          <div
            key={i}
            className={`absolute -translate-x-1/2 ${move} ${fade} ${phase >= 2 ? "opacity-100" : "opacity-0"}`}
            style={{ left: `${forgedX}%`, top: `${1.75 + i * 1.5}rem` }}
          >
            <span
              className={`block max-w-[7rem] truncate rounded border px-1.5 py-0.5 font-mono text-[10px] leading-4 ${
                truth
                  ? "border-[#F85149]/60 bg-[#F85149]/15 text-[#FF7B72]"
                  : "border-[#30363D] bg-[#0D1117] text-[#8B949E]"
              }`}
            >
              {l.parts.map((p) => p.t).join("")}
            </span>
          </div>
        ))}
      </div>

      {/* Node */}
      <div className="grid grid-cols-4 gap-2 text-[11px] leading-tight">
        <div className={nodeCls(0)}>
          <span className="font-medium text-[#E6EDF3]">Input</span>
          <span className="text-[#8B949E]">penyerang</span>
        </div>

        <div className={nodeCls(1)}>
          <span className="font-medium text-[#E6EDF3]">Logger</span>
          <span
            className={`flex min-w-0 max-w-full flex-col items-center gap-1 ${fade} ${phase >= 2 ? "opacity-100" : "opacity-0"}`}
          >
            {filterLabel ? (
              <span
                title={filterLabel}
                className={`max-w-full truncate rounded border px-1 text-[10px] ${
                  bad
                    ? "border-[#F85149]/40 bg-[#F85149]/10 text-[#F85149]"
                    : "border-[#3FB950]/40 bg-[#3FB950]/10 text-[#3FB950]"
                }`}
              >
                {filterLabel}
              </span>
            ) : (
              <span className="text-[10px] text-[#8B949E]">tanpa filter</span>
            )}
            {lines.length > 1 && truth && (
              <span className="font-semibold text-[#F85149]">1 → {lines.length} baris</span>
            )}
            {longInput && !bad && <span className="text-[#3FB950]">dipotong</span>}
          </span>
        </div>

        <div className={nodeCls(2)}>
          <span className="font-medium text-[#E6EDF3]">File log</span>
          <span
            className={`flex w-full flex-col items-center gap-1 px-1 ${fade} ${phase >= 4 ? "opacity-100" : "opacity-0"}`}
          >
            {longInput ? (
              <>
                <span className="h-1.5 w-full overflow-hidden rounded bg-[#21262D]">
                  <span
                    className="block h-full rounded transition-[width] duration-700 motion-reduce:transition-none"
                    style={{
                      width: phase >= 4 ? (bad ? "100%" : "25%") : "0%",
                      background: bad ? "#F85149" : "#3FB950",
                    }}
                  />
                </span>
                <span style={{ color: bad ? "#F85149" : "#3FB950" }}>{bad ? "membengkak" : "terbatas"}</span>
              </>
            ) : (
              <>
                <span className="flex w-full flex-col gap-0.5">
                  {lines.map((l, i) => (
                    <span
                      key={i}
                      className="h-1 rounded transition-all duration-500 motion-reduce:transition-none"
                      style={{
                        background: truth && l.forged ? "#F85149" : "#8B949E",
                        opacity: phase >= 4 ? 1 : 0,
                        transform: phase >= 4 ? "translateX(0)" : "translateX(-6px)",
                        transitionDelay: phase >= 4 ? `${i * 500}ms` : "0ms",
                      }}
                    />
                  ))}
                </span>
                <span className="text-[#8B949E]">{lines.length} baris</span>
              </>
            )}
          </span>
        </div>

        <div className={`${nodeCls(3)} ${hasViewer ? "" : "opacity-40"}`}>
          <span className="font-medium text-[#E6EDF3]">Viewer</span>
          {hasViewer && res?.viewer ? (
            <span className={`${fade} ${phase >= 5 ? "opacity-100" : "opacity-50"}`}>
              {phase >= 5 ? (
                res.viewer.mode === "raw" ? (
                  <span className="font-semibold text-[#F85149]">⚠ HTML aktif</span>
                ) : (
                  <span className="font-semibold text-[#3FB950]">teks aman</span>
                )
              ) : (
                <span className="text-[#8B949E]">menunggu</span>
              )}
            </span>
          ) : (
            <span className="text-[#8B949E]">tidak dipakai</span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel kanan: strip + isi file log + viewer                          */
/* ------------------------------------------------------------------ */

function LogPanel({ ctx, L }: { ctx: SimCtx<LogConfig>; L: Required<Labels> }) {
  const { variant, payload: focus, result: res, token, seen, tourStep } = ctx;
  // false = "seperti dilihat analis" (baris palsu tidak ditandai)
  const [truth, setTruth] = useState(true);

  // Setiap pindah langkah pemandu, kembali ke tampilan yang sebenarnya.
  useEffect(() => {
    if (tourStep !== null) setTruth(true);
  }, [tourStep]);

  const o = res ? OUTCOME[res.outcome] : undefined;
  const lines = res?.lines ?? [];
  const phase = usePipelinePhase(token, seen, lines.length, !!res?.viewer);
  const arrived = phase >= 4; // paket tiba di file log: baris-baris muncul
  const viewerArrived = phase >= 5 || !res?.viewer; // paket loncat ke viewer
  const forgedCount = lines.filter((l) => l.forged).length;

  return (
    <div className="space-y-4">
      <PipelineStrip raw={focus.raw} res={res} variant={variant} phase={phase} truth={truth} />

      <div className="rounded-lg border border-[#21262D] bg-[#161B22]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
          <span className="flex items-center gap-2">
            <span className="font-medium text-[#E6EDF3]">{L.file}</span>
            <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[#F85149]">
              {focus.id.toUpperCase()}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={truth}
              onClick={() => setTruth((t) => !t)}
              className="rounded border border-[#21262D] px-3 py-2 text-xs text-[#8B949E] transition-colors hover:border-[#F0883E] hover:text-[#F0883E]"
            >
              {truth ? "Lihat seperti analis" : "Tampilkan yang sebenarnya"}
            </button>
            <button
              type="button"
              onClick={ctx.replay}
              className="rounded border border-[#21262D] px-3 py-2 text-xs text-[#8B949E] transition-colors hover:border-[#F0883E] hover:text-[#F0883E]"
            >
              Putar ulang
            </button>
          </span>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#8B949E]">Input penyerang</span>
            <span className="min-w-0 break-all rounded border border-[#F85149]/40 bg-[#F85149]/10 px-2 py-1 font-mono text-[#FF7B72]">
              {focus.raw}
            </span>
          </div>

          <p className="text-xs" style={{ color: forgedCount > 0 ? "#F85149" : "#8B949E" }} aria-live="polite">
            Aplikasi memanggil logger 1 kali. File log memuat {lines.length} baris.
            {forgedCount > 0 && truth ? ` ${forgedCount} di antaranya palsu.` : ""}
          </p>

          <div className="overflow-hidden rounded-md border border-[#21262D] bg-[#0D1117] py-2">
            {lines.length === 0 && (
              <p className="px-3 py-2 text-sm text-[#8B949E]">Hasil untuk input ini belum tersedia.</p>
            )}
            {lines.map((l, i) => (
              <div
                key={`${token}:${i}`}
                className={`flex gap-3 border-l-2 px-3 py-1 font-mono text-[13px] leading-6 transition-all duration-500 motion-reduce:transition-none ${
                  arrived ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
                } ${truth && l.forged ? "border-[#F85149] bg-[#F85149]/10" : "border-transparent"}`}
                style={{ transitionDelay: arrived ? `${i * 500 + 150}ms` : "0ms" }}
              >
                <span className="w-4 shrink-0 select-none text-right text-[#8B949E]">{i + 1}</span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-all text-[#C9D1D9]">
                  {l.parts.map((p, k) => (
                    <span key={k} className={truth && p.src === "user" ? CHIP : ""}>
                      {p.t}
                    </span>
                  ))}
                  {l.note && <span className="ml-2 text-xs text-[#8B949E]">({l.note})</span>}
                </span>
                {truth && l.forged && (
                  <span className="h-fit shrink-0 rounded-full border border-[#F85149]/40 bg-[#F85149]/10 px-2 py-0.5 text-[10px] font-semibold text-[#F85149]">
                    PALSU
                  </span>
                )}
              </div>
            ))}
          </div>

          {!truth && forgedCount > 0 && (
            <p className="text-xs leading-relaxed text-[#D29922]">
              Dari sini, baris palsu tidak bisa dibedakan dari catatan asli. Analis maupun alat otomatis akan
              mengira kejadian itu nyata.
            </p>
          )}

          {res?.viewer && (
            <div className="rounded-md border border-[#21262D] bg-[#0D1117]">
              <div className="border-b border-[#21262D] px-3 py-1.5 text-xs text-[#8B949E]">
                Tampilan di web log viewer ·{" "}
                <span style={{ color: res.viewer.mode === "raw" ? "#F85149" : "#3FB950" }}>
                  {res.viewer.mode === "raw" ? "teks mentah" : "di-encode"}
                </span>
              </div>
              <div className="p-3 font-mono text-[13px] leading-6 text-[#C9D1D9]">
                {res.viewer.mode === "raw" ? (
                  <>
                    <span>{res.viewer.prefix}</span>
                    <span
                      key={`${token}:viewer`}
                      className={`inline-block rounded border border-[#F85149]/50 bg-[#F85149]/15 px-2 py-0.5 text-xs text-[#FF7B72] transition-all duration-500 motion-reduce:transition-none ${
                        viewerArrived ? "scale-100 opacity-100" : "scale-90 opacity-0"
                      }`}
                      style={{ transitionDelay: viewerArrived ? "150ms" : "0ms" }}
                    >
                      ⚠ elemen HTML aktif
                    </span>
                    {res.viewer.live && <p className="mt-2 font-sans text-xs text-[#F85149]">{res.viewer.live}</p>}
                  </>
                ) : (
                  <>
                    <span className="break-all">
                      {res.viewer.prefix}
                      {res.viewer.text}
                    </span>
                    <p className="mt-2 font-sans text-xs text-[#3FB950]">
                      Tampil apa adanya sebagai teks. Tidak ada yang dieksekusi.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {res && o && (
            <div className="space-y-1.5">
              <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${o.cls}`}>
                {res.label ?? o.label}
              </span>
              <p className="text-sm leading-relaxed text-[#C9D1D9]">{res.reason}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Entry point template                                                */
/* ------------------------------------------------------------------ */

export default function LogFileSimulation({ config }: { config: LogConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };

  return (
    <SimulationShell
      config={config}
      labels={L}
      controlsTitle="Pilih implementasi, lalu lihat apa yang terjadi pada log"
      gridClass="lg:items-start"
      rawMono
      rawBreakAll
      renderRight={(c) => <LogPanel ctx={c} L={L} />}
    />
  );
}
