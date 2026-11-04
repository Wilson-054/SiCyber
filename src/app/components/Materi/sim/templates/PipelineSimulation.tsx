"use client";

import SimulationShell, { type SimCtx } from "../SimulationShell";
import { useArrived } from "../hooks";
import { splitLabel } from "../format";
import { LockIcon } from "../icons";
import { OUTCOME, type OutcomeStyle } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";

/* ------------------------------------------------------------------ */
/* Template "pipeline": payload bergerak melewati tahap-tahap, dan      */
/* di mana ia berhenti bergantung pada implementasinya.                */
/* ------------------------------------------------------------------ */

type Stage = { id: string; label: string; icon?: string };
type Result = BaseResult & { stoppedAt: string | null };
// Yang diterima database. `{input}` diganti teks payload.
// mode "separate" = nilai dikirim di samping perintah (parameterized).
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

/* ------------------------------------------------------------------ */
/* Glif dan ikon tahap                                                 */
/* ------------------------------------------------------------------ */

// Digambar sebagai path (bukan glif teks) agar tampil sama di semua perangkat.
function Glyph({ kind }: { kind: "check" | "cross" | "bang" }) {
  const common = {
    stroke: "#0D1117",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    fill: "none",
  };
  if (kind === "check") return <path d="M-4 0 L-1 3.5 L4.5 -3" {...common} />;
  if (kind === "cross") return <path d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5" {...common} />;
  return <path d="M0 -4.5 L0 1.5 M0 4.5 L0 4.6" {...common} />;
}

// Ikon garis sederhana untuk tahap pipeline (tanpa file gambar).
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

/* ------------------------------------------------------------------ */
/* Panel perakitan query: gerakannya adalah pelajarannya               */
/*  - inline:   teks penyerang MASUK ke dalam perintah                 */
/*  - separate: teks berjalan dalam kapsul tersegel, tidak pernah menyatu */
/* ------------------------------------------------------------------ */

const CHIP =
  "min-w-0 break-all rounded border border-[#F85149]/40 bg-[#F85149]/10 px-2 py-1 font-mono text-xs text-[#FF7B72]";

function QueryView({
  variant,
  payload,
  result,
  stages,
  assembled,
  token,
}: {
  variant: Variant;
  payload: BasePayload;
  result: Result | undefined;
  stages: Stage[];
  assembled: boolean;
  token: string;
}) {
  const q = variant.query;
  if (!q) return null;

  // Diblokir sebelum tahap terakhir = query bahkan tidak pernah dibentuk.
  const stopIdx =
    result && result.stoppedAt !== null ? stages.findIndex((s) => s.id === result.stoppedAt) : -1;
  const blockedEarly = result?.outcome === "neutralized" && stopIdx >= 0 && stopIdx < stages.length - 1;
  const inlineParts = q.template.split("{input}");
  // "%s" adalah penanda mode parameterized (separate).
  const sepParts = q.template.split("%s");

  const codeCls =
    "whitespace-pre-wrap break-words font-mono text-[13px] leading-6 text-[#C9D1D9] sm:text-sm";

  const trayGone = assembled && !blockedEarly;
  const tray = (
    <div
      className={`grid transition-[grid-template-rows,margin] duration-700 ease-in motion-reduce:transition-none ${
        trayGone ? "-mb-3 grid-rows-[0fr]" : "grid-rows-[1fr]"
      }`}
    >
      <div
        className={`flex items-center gap-2 transition-all duration-700 ease-in motion-reduce:transition-none ${
          trayGone ? "min-h-0 translate-y-7 opacity-0" : "min-h-9 opacity-100"
        }`}
      >
        <span className="shrink-0 text-xs text-[#8B949E]">Input penyerang</span>
        <span className={CHIP}>{payload.raw}</span>
        {blockedEarly && (
          <span className="inline-block h-7 w-3 shrink-0 rounded bg-[#3FB950]" aria-hidden="true" />
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-full flex-col rounded-lg border border-[#21262D] bg-[#161B22]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
        <span className="font-medium text-[#E6EDF3]">Query yang dirakit</span>
        <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[#F85149]">
          {payload.id.toUpperCase()}
        </span>
        <span>ketuk payload lain untuk mengganti</span>
      </div>

      {/* diberi key token agar pilihan baru dipasang ulang di keadaan awal */}
      <div key={token} className="flex flex-1 flex-col justify-center gap-3 p-4">
        {tray}

        {blockedEarly ? (
          <p className="text-sm leading-relaxed text-[#3FB950]">
            Ditolak di tahap {stages[stopIdx].label} sebelum query dibentuk. Tidak ada perintah
            yang sampai ke database.
          </p>
        ) : q.mode === "separate" ? (
          <>
            <div className={codeCls}>
              {sepParts.map((part, i) => (
                <span key={i}>
                  {part}
                  {i < sepParts.length - 1 && (
                    <span className="rounded border border-[#F0883E]/50 bg-[#F0883E]/10 px-1 text-[#F0883E]">
                      %s
                    </span>
                  )}
                </span>
              ))}
            </div>
            <div className="rounded-md border border-dashed border-[#3FB950]/50 bg-[#3FB950]/5 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs text-[#3FB950]">
                <LockIcon />
                Dikirim terpisah sebagai data. Tidak pernah menjadi bagian dari perintah.
              </p>
              <div
                className={`flex min-h-9 items-center transition-all duration-700 ease-out motion-reduce:transition-none ${
                  assembled ? "translate-y-0 opacity-100" : "-translate-y-6 opacity-0"
                }`}
                style={{ transitionDelay: assembled ? "350ms" : "0ms" }}
              >
                <span className={CHIP}>{payload.raw}</span>
              </div>
            </div>
          </>
        ) : (
          <div className={codeCls}>
            {inlineParts.map((part, i) => (
              <span key={i}>
                {part}
                {i < inlineParts.length - 1 && (
                  <span
                    className={`rounded outline outline-dashed box-decoration-clone transition-all duration-700 ease-out motion-reduce:transition-none ${
                      assembled
                        ? "bg-[#F85149]/25 text-[#FF7B72] outline-transparent"
                        : "bg-[#F85149]/0 text-transparent outline-[#F85149]/60"
                    }`}
                    style={{ transitionDelay: assembled ? "350ms" : "0ms" }}
                  >
                    {payload.raw}
                  </span>
                )}
              </span>
            ))}
          </div>
        )}

        {q.note && !blockedEarly && (
          <p className="border-t border-[#21262D] pt-3 text-sm leading-relaxed text-[#C9D1D9]">{q.note}</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Lajur payload                                                       */
/* ------------------------------------------------------------------ */

const W = 360; // satuan SVG. Ukurannya untuk ponsel, membesar di desktop.
const LANE_H = 38;
const TOP = 74;
const X_FIRST = 56;
const X_LAST = 304;
const STAGGER_MS = 250;
const MARKER_DELAY_MS = 950; // transisi paket berdurasi 1000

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
  const { variant, step, focusId, pickPayload, seen, runKey } = ctx;

  // Lajur diputar ulang saat implementasi berganti, tidak saat skenario berganti.
  const laneToken = `${variant.id}:${runKey}`;
  const go = useArrived(laneToken, seen);

  const n = stages.length;
  const xs = stages.map((_, i) => X_FIRST + (i * (X_LAST - X_FIRST)) / (n - 1));
  const H = TOP + payloads.length * LANE_H + 6;

  return (
    <div className="min-w-0 rounded-lg border border-[#21262D] bg-[#161B22] p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-[#E6EDF3]">{L.journey}</span>
        <button
          type="button"
          onClick={ctx.replay}
          className="rounded border border-[#21262D] px-3 py-2 text-xs text-[#8B949E] transition-colors hover:border-[#F0883E] hover:text-[#F0883E]"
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
        {/* ikon, kolom, dan label tahap */}
        {stages.map((s, i) => {
          const lines = splitLabel(s.label);
          const kind = s.icon ?? (i === 0 ? "user" : i === n - 1 ? "database" : "server");
          const lit = step?.stage === s.id;
          const tone = lit ? "#F0883E" : "#8B949E";
          return (
            <g key={s.id}>
              {lit && (
                <circle
                  cx={xs[i]}
                  cy={20}
                  r={16}
                  fill="#F0883E"
                  fillOpacity={0.12}
                  stroke="#F0883E"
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
                stroke={lit ? "#F0883E" : "#30363D"}
                strokeOpacity={lit ? 0.7 : 1}
                strokeDasharray="3 4"
              />
            </g>
          );
        })}

        {/* lajur */}
        {payloads.map((p, i) => {
          const res = variant.results[p.id];
          const o: OutcomeStyle | undefined = res ? OUTCOME[res.outcome] : undefined;
          const y = TOP + i * LANE_H + LANE_H / 2;
          const focused = p.id === focusId;
          const dim = step !== null && !focused; // pemandu menyorot satu payload

          let endIdx = 0;
          if (res) {
            const idx = res.stoppedAt === null ? n - 1 : stages.findIndex((s) => s.id === res.stoppedAt);
            endIdx = idx >= 0 ? idx : n - 1;
          }
          const endX = xs[endIdx];
          const neutralized = res?.outcome === "neutralized";
          const blockedEarly = neutralized && endIdx < n - 1;
          const glyph = neutralized ? (blockedEarly ? "cross" : "check") : "bang";
          const arriveDelay = `${i * STAGGER_MS + MARKER_DELAY_MS}ms`;
          const packetColor = go && neutralized ? "#3FB950" : "#F85149";

          return (
            <g
              key={p.id}
              onClick={() => pickPayload(p.id)}
              className="transition-opacity duration-300 motion-reduce:transition-none"
              style={{ cursor: "pointer", opacity: dim ? 0.35 : 1 }}
            >
              {/* pita yang bisa diketuk, diberi garis tepi untuk payload yang difokuskan */}
              <rect
                x={4}
                y={y - LANE_H / 2 + 2}
                width={W - 8}
                height={LANE_H - 4}
                rx={7}
                fill="transparent"
                stroke={focused ? "#F0883E" : "none"}
                strokeOpacity={0.55}
              />
              <line x1={xs[0]} x2={xs[n - 1]} y1={y} y2={y} stroke="#30363D" />

              <g
                key={`${laneToken}:${p.id}`}
                className="transition-transform duration-1000 ease-out motion-reduce:transition-none"
                style={{
                  transform: `translate(${go ? endX : xs[0]}px, ${y}px)`,
                  transitionDelay: `${i * STAGGER_MS}ms`,
                }}
              >
                <rect
                  x={-18}
                  y={-11}
                  width={36}
                  height={22}
                  rx={6}
                  fillOpacity={0.18}
                  className="transition-[fill,stroke] duration-300 motion-reduce:transition-none"
                  style={{ fill: packetColor, stroke: packetColor, transitionDelay: arriveDelay }}
                />
                <text
                  textAnchor="middle"
                  dy="0.35em"
                  fontSize="11"
                  fontFamily="monospace"
                  className="transition-[fill] duration-300 motion-reduce:transition-none"
                  style={{ fill: packetColor, transitionDelay: arriveDelay }}
                >
                  {p.id.toUpperCase()}
                </text>
              </g>

              {res && o && (
                <g
                  key={`m:${laneToken}:${p.id}`}
                  className="transition-opacity duration-300 motion-reduce:transition-none"
                  style={{ opacity: go ? 1 : 0, transitionDelay: arriveDelay }}
                >
                  <g transform={`translate(${endX + 30} ${y})`}>
                    {blockedEarly ? (
                      <rect x={-9} y={-14} width={18} height={28} rx={5} fill={o.color} />
                    ) : (
                      <>
                        {!neutralized && (
                          <circle
                            r={9}
                            fill={o.color}
                            className="animate-ping motion-reduce:animate-none"
                            style={{
                              transformBox: "fill-box",
                              transformOrigin: "center",
                              animationIterationCount: 3,
                              animationDelay: arriveDelay,
                            }}
                          />
                        )}
                        <circle r={9} fill={o.color} />
                      </>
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

/* ------------------------------------------------------------------ */
/* Entry point template                                                */
/* ------------------------------------------------------------------ */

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
            assembled={c.run}
            token={c.token}
          />
        ) : null
      }
      renderRight={(c) => <LanesPanel config={config} ctx={c} L={L} />}
    />
  );
}
