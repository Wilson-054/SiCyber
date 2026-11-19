"use client";

import type { CSSProperties } from "react";
import SimulationShell, { type SimCtx } from "../SimulationShell";
import { splitLabel } from "../format";
import { LockIcon } from "../icons";
import { OUTCOME, stagger, type OutcomeStyle } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";
import { DangerBadge } from "../../../../ui";

type Stage = { id: string; label: string; icon?: string };
type Result = BaseResult & { stoppedAt: string | null };
type QuerySpec = { template: string; mode?: "inline" | "separate"; note?: string };
type Variant = {
  id: string;
  tag: Tag;
  label: string;
  code: string;
  explanation: string;
  query?: QuerySpec;
  results: Record<string, Result | undefined>;
};

const DEFAULT_LABELS = {
  journey: "Perjalanan payload",
  list: "Payload serangan",
  listHint: "(ketuk untuk detail)",
  detail: "Cara kerja payload",
  ariaJourney: "Animasi payload bergerak melewati tiap tahap. Hasil tiap payload ada di daftar di bawahnya.",
  allSafe: "Semua {total} serangan berhasil diblokir",
  someBad: "{n} dari {total} serangan berhasil menembus",
  legendBad: "serangan lolos",
  legendGood: "serangan dinetralkan",
  missing: "Hasil untuk payload ini belum tersedia di implementasi ini.",
};
type Labels = Partial<typeof DEFAULT_LABELS>;

export type PipelineConfig = {
  stages: Stage[];
  payloads: BasePayload[];
  variants: Variant[];
  tour?: TourStep[];
  rules?: Rule[];
  labels?: Labels;
};

function Glyph({ kind }: { kind: "check" | "cross" | "bang" }) {
  const common = {
    stroke: "var(--color-bg)",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    fill: "none",
  };
  if (kind === "check") return <path d="M-4 0 L-1 3.5 L4.5 -3" {...common} />;
  if (kind === "cross") return <path d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5" {...common} />;
  return <path d="M0 -4.5 L0 1.5 M0 4.5 L0 4.6" {...common} />;
}

function StageIcon({ kind, x, y, color }: { kind: string; x: number; y: number; color: string }) {
  return (
    <g
      transform={`translate(${x} ${y})`}
      stroke={color}
      strokeWidth={1.5}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "user" && (
        <>
          <circle cx={0} cy={-5} r={4.5} />
          <path d="M-9 9 C-9 1 9 1 9 9" />
        </>
      )}
      {kind === "server" && (
        <>
          <rect x={-9} y={-10} width={18} height={8} rx={2} />
          <rect x={-9} y={2} width={18} height={8} rx={2} />
          <circle cx={-5} cy={-6} r={0.8} fill={color} />
          <circle cx={-5} cy={6} r={0.8} fill={color} />
        </>
      )}
      {kind === "database" && (
        <>
          <ellipse cx={0} cy={-7} rx={9} ry={3.5} />
          <path d="M-9 -7 V7 C-9 9.5 9 9.5 9 7 V-7" />
          <path d="M-9 0 C-9 2.5 9 2.5 9 0" />
        </>
      )}
      {kind === "bell" && (
        <>
          <path d="M-6 5 H6 C4.5 3.5 4 1 4 -2 A4 4 0 0 0 -4 -2 C-4 1 -4.5 3.5 -6 5 Z" />
          <path d="M-2 8 H2" />
        </>
      )}
      {kind === "browser" && (
        <>
          <rect x={-10} y={-8} width={20} height={16} rx={2} />
          <path d="M-10 -3 H10" />
        </>
      )}
      {!["user", "server", "database", "browser", "bell"].includes(kind) && (
        <rect x={-8} y={-8} width={16} height={16} rx={3} />
      )}
    </g>
  );
}

const CHIP =
  "min-w-0 break-all rounded border border-danger/40 bg-danger/10 px-2 py-1 font-mono text-xs text-danger-soft";

function QueryView({
  variant,
  payload,
  result,
  stages,
  animKey,
}: {
  variant: Variant;
  payload: BasePayload;
  result: Result | undefined;
  stages: Stage[];
  animKey: string;
}) {
  const q = variant.query;
  if (!q) return null;

  const stopIdx =
    result && result.stoppedAt !== null ? stages.findIndex((s) => s.id === result.stoppedAt) : -1;
  const blockedEarly = result?.outcome === "neutralized" && stopIdx >= 0 && stopIdx < stages.length - 1;
  const inlineParts = q.template.split("{input}");
  const sepParts = q.template.split("%s");

  const codeCls =
    "whitespace-pre-wrap break-words font-mono text-[13px] leading-6 text-fg-soft sm:text-sm";

  // Input penyerang hanya ditampilkan di nampan bila ia ditolak sebelum menjadi bagian query.
  const tray = blockedEarly && (
    <div className="fx-in flex min-h-9 items-center gap-2">
      <span className="shrink-0 text-xs text-muted">Input penyerang</span>
      <span className={CHIP}>{payload.raw}</span>
      <span className="inline-block h-7 w-3 shrink-0 rounded bg-ok" aria-hidden="true" />
    </div>
  );

  return (
    <div className="flex h-full flex-col rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted">
        <span className="font-medium text-fg">Query yang dirakit</span>
        <DangerBadge>
          {payload.id.toUpperCase()}
        </DangerBadge>
        <span>ketuk payload lain untuk mengganti</span>
      </div>

      <div key={animKey} className="flex flex-1 flex-col justify-center gap-3 p-4">
        {tray}

        {blockedEarly ? (
          <p className="text-sm leading-relaxed text-ok">
            Ditolak di tahap {stages[stopIdx].label} sebelum query dibentuk. Tidak ada perintah
            yang sampai ke database.
          </p>
        ) : q.mode === "separate" ? (
          <>
            <div className={`fx-in ${codeCls}`}>
              {sepParts.map((part, i) => (
                <span key={i}>
                  {part}
                  {i < sepParts.length - 1 && (
                    <span className="rounded border border-accent/50 bg-accent/10 px-1 text-accent">
                      %s
                    </span>
                  )}
                </span>
              ))}
            </div>
            <div className="rounded-md border border-dashed border-ok/50 bg-ok/5 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs text-ok">
                <LockIcon />
                Dikirim terpisah sebagai data. Tidak pernah menjadi bagian dari perintah.
              </p>
              <div className="fx-in flex min-h-9 items-center" style={stagger(1, 300)}>
                <span className={CHIP}>{payload.raw}</span>
              </div>
            </div>
          </>
        ) : (
          <div className={`fx-in ${codeCls}`}>
            {inlineParts.map((part, i) => (
              <span key={i}>
                {part}
                {i < inlineParts.length - 1 && (
                  <span className="rounded bg-danger/25 text-danger-soft box-decoration-clone">
                    {payload.raw}
                  </span>
                )}
              </span>
            ))}
          </div>
        )}

        {q.note && !blockedEarly && (
          <p className="border-t border-line pt-3 text-sm leading-relaxed text-fg-soft">{q.note}</p>
        )}
      </div>
    </div>
  );
}

const W = 360;
const LANE_H = 38;
const TOP = 74;
const X_FIRST = 56;
const X_LAST = 304;
const STAGGER_MS = 250; // jeda keberangkatan antar lajur
const MS_PER_UNIT = 5; // kecepatan paket: milidetik per satuan jarak (perjalanan penuh sekitar 1,2 detik)
const MIN_TRAVEL_MS = 400; // paket yang berhenti di tahap awal tetap terlihat bergerak

function LanesPanel({
  config,
  ctx,
  L,
}: {
  config: PipelineConfig;
  ctx: SimCtx<PipelineConfig>;
  L: Required<Labels>;
}) {
  const { stages, payloads } = config;
  const { variant, step, payload: focus, pickPayload, variantKey } = ctx;

  const n = stages.length;
  const xs = stages.map((_, i) => X_FIRST + (i * (X_LAST - X_FIRST)) / (n - 1));
  const H = TOP + payloads.length * LANE_H + 6;

  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-fg">{L.journey}</span>
        <button
          type="button"
          onClick={ctx.replay}
          className="rounded border border-line px-3 py-2 text-xs text-muted transition-colors hover:border-accent hover:text-accent"
        >
          Putar ulang
        </button>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mx-auto h-auto w-full max-w-md"
        role="img"
        aria-label={L.ariaJourney}
      >
        {stages.map((s, i) => {
          const lines = splitLabel(s.label);
          const kind = s.icon ?? (i === 0 ? "user" : i === n - 1 ? "database" : "server");
          const lit = step?.stage === s.id;
          const tone = lit ? "var(--color-accent)" : "var(--color-muted)";
          return (
            <g key={s.id}>
              {lit && (
                <circle
                  cx={xs[i]}
                  cy={20}
                  r={16}
                  fill="var(--color-accent)"
                  fillOpacity={0.12}
                  stroke="var(--color-accent)"
                  strokeOpacity={0.6}
                />
              )}
              <StageIcon kind={kind} x={xs[i]} y={20} color={tone} />
              {lines.map((line, k) => (
                <text
                  key={k}
                  x={xs[i]}
                  y={lines.length === 1 ? 52 : 46 + k * 13}
                  textAnchor="middle"
                  fontSize="11"
                  fill={tone}
                >
                  {line}
                </text>
              ))}
              <line
                x1={xs[i]}
                x2={xs[i]}
                y1={64}
                y2={H - 4}
                stroke={lit ? "var(--color-accent)" : "var(--color-line-strong)"}
                strokeOpacity={lit ? 0.7 : 1}
                strokeDasharray="3 4"
              />
            </g>
          );
        })}

        {payloads.map((p, i) => {
          const res = variant.results[p.id];
          const o: OutcomeStyle | undefined = res ? OUTCOME[res.outcome] : undefined;
          const y = TOP + i * LANE_H + LANE_H / 2;
          const focused = p.id === focus.id;
          const dim = step !== null && !focused;

          let endIdx = 0;
          if (res) {
            const idx = res.stoppedAt === null ? n - 1 : stages.findIndex((s) => s.id === res.stoppedAt);
            endIdx = idx >= 0 ? idx : n - 1;
          }
          const endX = xs[endIdx];
          const neutralized = res?.outcome === "neutralized";
          const blockedEarly = neutralized && endIdx < n - 1;
          const glyph = neutralized ? (blockedEarly ? "cross" : "check") : "bang";
          const packetColor = neutralized ? "var(--color-ok)" : "var(--color-danger)";

          // Paket menunggu di tahap pertama, berangkat sesuai urutan lajur, lalu meluncur ke tahap akhirnya.
          const dist = endX - xs[0];
          const travelMs = Math.max(MIN_TRAVEL_MS, Math.round(dist * MS_PER_UNIT));
          const departMs = i * STAGGER_MS;
          const markerMs = departMs + (dist > 0 ? travelMs : 400);

          return (
            <g
              key={p.id}
              onClick={() => pickPayload(p.id)}
              className="transition-opacity duration-300 motion-reduce:transition-none"
              style={{ cursor: "pointer", opacity: dim ? 0.35 : 1 }}
            >
              <rect
                x={4}
                y={y - LANE_H / 2 + 2}
                width={W - 8}
                height={LANE_H - 4}
                rx={7}
                fill="transparent"
                stroke={focused ? "var(--color-accent)" : "none"}
                strokeOpacity={0.55}
              />
              <line x1={xs[0]} x2={xs[n - 1]} y1={y} y2={y} stroke="var(--color-line-strong)" />

              {/* Posisi akhir di <g> luar, gerakan di <g> dalam: keduanya memakai transform dan tidak boleh satu elemen. */}
              <g key={`${variantKey}:${p.id}`} transform={`translate(${endX} ${y})`}>
                <g
                  className={dist > 0 ? "fx-move" : "fx-in"}
                  style={
                    {
                      animationDelay: `${departMs}ms`,
                      "--move-from": `${-dist}px`,
                      "--move-ms": `${travelMs}ms`,
                    } as CSSProperties
                  }
                >
                  <rect
                    x={-18}
                    y={-11}
                    width={36}
                    height={22}
                    rx={6}
                    fillOpacity={0.18}
                    style={{ fill: packetColor, stroke: packetColor }}
                  />
                  <text
                    textAnchor="middle"
                    dy="0.35em"
                    fontSize="11"
                    fontFamily="monospace"
                    style={{ fill: packetColor }}
                  >
                    {p.id.toUpperCase()}
                  </text>
                </g>
              </g>

              {res && o && (
                <g key={`m:${variantKey}:${p.id}`} transform={`translate(${endX + 30} ${y})`}>
                  <g className="fx-in" style={{ animationDelay: `${markerMs}ms` }}>
                    {blockedEarly ? (
                      <rect x={-9} y={-14} width={18} height={28} rx={5} fill={o.color} />
                    ) : (
                      <circle r={9} fill={o.color} />
                    )}
                    <Glyph kind={glyph} />
                  </g>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function PipelineSimulation({ config }: { config: PipelineConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };

  return (
    <SimulationShell
      config={config}
      labels={L}
      controlsTitle="Pilih implementasi, lalu lihat apa yang terjadi"
      gridClass="lg:items-stretch"
      rawMono
      rawBreakAll
      renderBelow={(c) =>
        c.variant.query ? (
          <QueryView
            variant={c.variant}
            payload={c.payload}
            result={c.result}
            stages={config.stages}
            animKey={c.animKey}
          />
        ) : null
      }
      renderRight={(c) => <LanesPanel config={config} ctx={c} L={L} />}
    />
  );
}