"use client";

import { useState } from "react";
import SimulationShell, { type SimCtx } from "../SimulationShell";
import { OUTCOME, TONE, stagger } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";
import { Card, GhostButton, OutcomePill, PanelHeader, PayloadChip } from "../../../../ui";

type Part = { t: string; src: "app" | "user" };
type LogLine = { parts: Part[]; forged?: boolean; note?: string };
type Viewer = { mode: "raw" | "encoded"; prefix?: string; text: string; live?: string };
type LogResult = BaseResult & {
  lines: LogLine[];
  viewer?: Viewer;
};
type Variant = {
  id: string;
  tag: Tag;
  label: string;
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

const CHIP = "rounded bg-danger/20 px-0.5 text-danger-soft";

// Posisi horizontal (persen lebar) keempat node: input, logger, file log, viewer.
const NODE_X = [12.5, 37.5, 62.5, 87.5];

function PipelineNode({
  index,
  active,
  dim,
  children,
}: {
  index: number;
  active: boolean;
  dim?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`fx-in flex min-h-[5rem] min-w-0 flex-col items-center gap-1 rounded-md border bg-bg px-1 py-2 text-center ${
        active ? "border-accent/70" : "border-line"
      } ${dim ? "opacity-40" : ""}`}
      style={stagger(index)}
    >
      {children}
    </div>
  );
}

function PipelineStrip({
  res,
  variant,
  truth,
  lines,
  forgedLines,
  bad,
}: {
  res: LogResult | undefined;
  variant: Variant;
  truth: boolean;
  lines: LogLine[];
  forgedLines: LogLine[];
  bad: boolean;
}) {
  const viewer = res?.viewer;
  const hasViewer = !!viewer;
  const tone = bad ? TONE.bad : TONE.good;
  const longInput = lines.some((l) => !!l.note);
  const filterLabel = variant.tag === "vulnerable" ? null : (variant.filter ?? variant.label);
  const mainParts = lines[0]?.parts ?? [];

  // Keadaan akhir: paket berhenti di file log, atau di viewer bila ada.
  const activeNode = hasViewer ? 3 : 2;
  const packetX = NODE_X[activeNode];
  const forgedX = NODE_X[2];

  return (
    <Card role="group" aria-label="Perjalanan input sampai ke log" className="p-3">
      <p className="mb-2 text-xs font-medium text-muted">Perjalanan input sampai ke log</p>

      {/* Bagian ini murni ilustrasi: isinya sudah ada sebagai teks di node dan di isi file log. */}
      <div className="relative h-[3.25rem]" aria-hidden="true">
        <div
          className="absolute top-3 h-px bg-line"
          style={{ left: `${NODE_X[0]}%`, right: `${100 - NODE_X[3]}%` }}
        />
        <div
          className="absolute top-3 h-px bg-accent"
          style={{ left: `${NODE_X[0]}%`, width: `${packetX - NODE_X[0]}%` }}
        />
        {NODE_X.map((x, i) => (
          <span
            key={i}
            className={`absolute top-3 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
              packetX >= x ? "bg-accent" : "bg-line"
            }`}
            style={{ left: `${x}%` }}
          />
        ))}

        <div className="fx-in absolute top-0 -translate-x-1/2" style={{ left: `${packetX}%`, ...stagger(3) }}>
          <span
            className="flex items-center overflow-hidden rounded border border-line-strong bg-bg px-1 py-0.5 font-mono text-[10px] leading-4 text-muted"
            style={{ maxWidth: longInput && bad ? "10rem" : "7rem" }}
          >
            {mainParts.map((p, k) =>
              p.src === "user" ? (
                <span key={k} className={`max-w-[5rem] truncate ${truth ? CHIP : "text-fg-soft"}`}>
                  {p.t}
                </span>
              ) : (
                <span key={k} className="max-w-[2.5rem] shrink-0 truncate">
                  {p.t}
                </span>
              ),
            )}
            {longInput && !bad && <span className="ml-1 shrink-0 text-ok">✂</span>}
          </span>
        </div>

        {forgedLines.map((l, i) => (
          <div
            key={i}
            className="fx-in absolute -translate-x-1/2"
            style={{ left: `${forgedX}%`, top: `${1.75 + i * 1.5}rem`, ...stagger(3) }}
          >
            <span
              className={`block max-w-[7rem] truncate rounded border px-1.5 py-0.5 font-mono text-[10px] leading-4 ${
                truth
                  ? "border-danger/60 bg-danger/15 text-danger-soft"
                  : "border-line-strong bg-bg text-muted"
              }`}
            >
              {l.parts.map((p) => p.t).join("")}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-2 text-[11px] leading-tight">
        <PipelineNode index={0} active={false}>
          <span className="font-medium text-fg">Input</span>
          <span className="text-muted">penyerang</span>
        </PipelineNode>

        <PipelineNode index={1} active={false}>
          <span className="font-medium text-fg">Logger</span>
          <span className="flex min-w-0 max-w-full flex-col items-center gap-1">
            {filterLabel ? (
              <span
                title={filterLabel}
                className={`max-w-full truncate rounded border px-1 text-[10px] ${tone.badge}`}
              >
                {filterLabel}
              </span>
            ) : (
              <span className="text-[10px] text-muted">tanpa filter</span>
            )}
            {lines.length > 1 && truth && (
              <span className="font-semibold text-danger">1 → {lines.length} baris</span>
            )}
            {longInput && !bad && <span className="text-ok">dipotong</span>}
          </span>
        </PipelineNode>

        <PipelineNode index={2} active={activeNode === 2}>
          <span className="font-medium text-fg">File log</span>
          <span className="flex w-full flex-col items-center gap-1 px-1">
            {longInput ? (
              <>
                <span className="h-1.5 w-full overflow-hidden rounded bg-line">
                  <span
                    className={`block h-full rounded ${tone.bg}`}
                    style={{ width: bad ? "100%" : "25%" }}
                  />
                </span>
                <span className={tone.text}>{bad ? "membengkak" : "terbatas"}</span>
              </>
            ) : (
              <>
                <span className="flex w-full flex-col gap-0.5">
                  {lines.map((l, i) => (
                    <span
                      key={i}
                      className={`fx-in h-1 rounded ${truth && l.forged ? "bg-danger" : "bg-muted"}`}
                      style={stagger(i, 150, 300)}
                    />
                  ))}
                </span>
                <span className="text-muted">{lines.length} baris</span>
              </>
            )}
          </span>
        </PipelineNode>

        <PipelineNode index={3} active={activeNode === 3} dim={!hasViewer}>
          <span className="font-medium text-fg">Viewer</span>
          {viewer ? (
            viewer.mode === "raw" ? (
              <span className="font-semibold text-danger">⚠ HTML aktif</span>
            ) : (
              <span className="font-semibold text-ok">teks aman</span>
            )
          ) : (
            <span className="text-muted">tidak dipakai</span>
          )}
        </PipelineNode>
      </div>
    </Card>
  );
}
function LogPanel({ ctx, L }: { ctx: SimCtx<LogConfig>; L: Required<Labels> }) {
  const { variant, payload: focus, result: res } = ctx;
  // Panel dipasang ulang (key=animKey) tiap skenario berganti, jadi toggle ini kembali ke "yang sebenarnya".
  const [truth, setTruth] = useState(true);

  const o = res ? OUTCOME[res.outcome] : undefined;
  const lines = res?.lines ?? [];
  const forgedLines = lines.filter((l) => l.forged);
  const bad = !!res && res.outcome !== "neutralized";
  const viewer = res?.viewer;
  const viewerTone = viewer?.mode === "raw" ? TONE.bad : TONE.good;

  return (
    <div className="space-y-4">
      <PipelineStrip
        res={res}
        variant={variant}
        truth={truth}
        lines={lines}
        forgedLines={forgedLines}
        bad={bad}
      />

      <Card>
        <PanelHeader className="justify-between">
          <span className="flex items-center gap-2">
            <span className="font-medium text-fg">{L.file}</span>
            <span className="rounded border border-line px-1.5 py-0.5 font-mono text-muted">
              {focus.id.toUpperCase()}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <GhostButton onClick={() => setTruth((t) => !t)}>
              {truth ? "Lihat seperti analis" : "Tampilkan yang sebenarnya"}
            </GhostButton>
            <GhostButton onClick={ctx.replay}>Putar ulang</GhostButton>
          </span>
        </PanelHeader>

        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted">Input penyerang</span>
            <PayloadChip className="break-all">{focus.raw}</PayloadChip>
          </div>

          <p
            className={`text-xs ${forgedLines.length > 0 ? TONE.bad.text : "text-muted"}`}
            aria-live="polite"
          >
            Aplikasi memanggil logger 1 kali. File log memuat {lines.length} baris.
            {forgedLines.length > 0 && truth ? ` ${forgedLines.length} di antaranya palsu.` : ""}
          </p>

          <div className="overflow-hidden rounded-md border border-line bg-bg py-2">
            {lines.length === 0 && (
              <p className="px-3 py-2 text-sm text-muted">Hasil untuk input ini belum tersedia.</p>
            )}
            {lines.map((l, i) => (
              <div
                key={i}
                className={`fx-in flex gap-3 border-l-2 px-3 py-1 font-mono text-[13px] leading-6 ${
                  truth && l.forged ? "border-danger bg-danger/10" : "border-transparent"
                }`}
                style={stagger(i, 150, 300)}
              >
                <span className="w-4 shrink-0 select-none text-right text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-all text-fg-soft">
                  {l.parts.map((p, k) => (
                    <span key={k} className={truth && p.src === "user" ? CHIP : ""}>
                      {p.t}
                    </span>
                  ))}
                  {l.note && <span className="ml-2 text-xs text-muted">({l.note})</span>}
                </span>
                {truth && l.forged && (
                  <span className="h-fit shrink-0 rounded-full border border-danger/40 bg-danger/10 px-2 py-0.5 text-[10px] font-semibold text-danger">
                    PALSU
                  </span>
                )}
              </div>
            ))}
          </div>

          {!truth && forgedLines.length > 0 && (
            <p className="text-xs leading-relaxed text-warn">
              Dari sini, baris palsu tidak bisa dibedakan dari catatan asli. Analis maupun alat otomatis akan
              mengira kejadian itu nyata.
            </p>
          )}

          {viewer && (
            <div className="rounded-md border border-line bg-bg">
              <div className="border-b border-line px-3 py-1.5 text-xs text-muted">
                Tampilan di web log viewer ·{" "}
                <span className={viewerTone.text}>
                  {viewer.mode === "raw" ? "teks mentah" : "di-encode"}
                </span>
              </div>
              <div className="p-3 font-mono text-[13px] leading-6 text-fg-soft">
                {viewer.mode === "raw" ? (
                  <>
                    <span>{viewer.prefix}</span>
                    <span
                      className="fx-in inline-block rounded border border-danger/50 bg-danger/15 px-2 py-0.5 text-xs text-danger-soft"
                      style={stagger(lines.length, 150, 300)}
                    >
                      ⚠ elemen HTML aktif
                    </span>
                    {viewer.live && <p className="mt-2 font-sans text-xs text-danger">{viewer.live}</p>}
                  </>
                ) : (
                  <>
                    <span className="break-all">
                      {viewer.prefix}
                      {viewer.text}
                    </span>
                    <p className="mt-2 font-sans text-xs text-ok">
                      Tampil apa adanya sebagai teks. Tidak ada yang dieksekusi.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {res && o && (
            <div className="space-y-1.5">
              <OutcomePill className={o.cls}>{res.label ?? o.label}</OutcomePill>
              <p className="text-sm leading-relaxed text-fg-soft">{res.reason}</p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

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
      renderRight={(c) => <LogPanel key={c.animKey} ctx={c} L={L} />}
    />
  );
}