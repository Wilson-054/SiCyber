"use client";

import SimulationShell from "../SimulationShell";
import { LockIcon } from "../icons";
import { splitLabel } from "../format";
import { OUTCOME } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";

/* ------------------------------------------------------------------ */
/* Template "deptree": peta dependensi tempat kerentanan merambat ke   */
/* atas, dan tim hanya melihat sebagian pohonnya.                      */
/* ------------------------------------------------------------------ */

type Stage = { id: string; label: string };
// `node` = komponen yang rentan pada skenario ini.
type Payload = BasePayload & { node?: string };
// `cutAt` = komponen tempat kerentanan dihentikan.
type Result = BaseResult & { stoppedAt: string | null; cutAt?: string };
type TreeNode = {
  id: string;
  label: string;
  parent: string | null;
  locked?: boolean; // tidak bisa diperbarui (tertanam / firmware)
  unused?: boolean; // terpasang tetapi tidak pernah dipanggil
};
type TreeConfig = { nodes: TreeNode[] };
// visible = yang diketahui tim pada implementasi ini; removed = yang dihapus.
type VariantTree = { visible?: string[] | "all"; removed?: string[] };
type Variant = {
  id: string;
  tag: Tag;
  label: string;
  code: string;
  explanation: string;
  tree?: VariantTree;
  results: Record<string, Result | undefined>;
};

const DEFAULT_LABELS = {
  journey: "Perjalanan skenario",
  ariaJourney: "Tiga tahap yang dilalui skenario. Hasil tiap skenario ada di daftar di bawahnya.",
  list: "Skenario",
  listHint: "(ketuk untuk detail)",
  detail: "Latar skenario",
  allSafe: "Semua {total} skenario berhasil ditahan",
  someBad: "{n} dari {total} skenario berujung bahaya",
  legendBad: "kerentanan lolos",
  legendGood: "ditahan atau dimitigasi",
  missing: "Hasil untuk skenario ini belum tersedia di implementasi ini.",
};
type Labels = Partial<typeof DEFAULT_LABELS>;

export type DepTreeConfig = {
  stages: Stage[];
  tree: TreeConfig;
  payloads: Payload[];
  variants: Variant[];
  tour?: TourStep[];
  rules?: Rule[];
  labels?: Labels;
};

const TREE_STEP_MS = 380; // jeda antar level saat kerentanan memanjat
const MAX_DEPTH = 6;

/* ------------------------------------------------------------------ */
/* Strip gerbang: inventaris -> perbaikan -> dampak. Berhenti di mana? */
/* ------------------------------------------------------------------ */

function GatesStrip({
  title,
  ariaLabel,
  stages,
  result,
  go,
  litStage,
}: {
  title: string;
  ariaLabel: string;
  stages: Stage[];
  result: Result | undefined;
  go: boolean;
  litStage?: string;
}) {
  const n = stages.length;
  const xs = stages.map((_, i) => ((i + 0.5) / n) * 100);

  let endIdx = -1;
  if (result) {
    const idx = result.stoppedAt === null ? n - 1 : stages.findIndex((s) => s.id === result.stoppedAt);
    endIdx = idx >= 0 ? idx : n - 1;
  }
  const endColor = result ? (OUTCOME[result.outcome]?.color ?? "#8B949E") : "#8B949E";
  const span = xs[n - 1] - xs[0];
  const fill = endIdx > 0 ? ((xs[endIdx] - xs[0]) / span) * 100 : 0;

  return (
    <div className="rounded-lg border border-[#21262D] bg-[#161B22] p-4">
      <p className="mb-3 text-sm font-medium text-[#E6EDF3]">{title}</p>
      <div role="img" aria-label={ariaLabel}>
        <div className="relative h-5">
          <div
            className="absolute top-1/2 h-px -translate-y-1/2 bg-[#30363D]"
            style={{ left: `${xs[0]}%`, width: `${span}%` }}
          />
          <div
            className="absolute top-1/2 h-0.5 -translate-y-1/2 transition-[width] duration-[900ms] ease-out motion-reduce:transition-none"
            style={{
              left: `${xs[0]}%`,
              width: go ? `${(fill / 100) * span}%` : "0%",
              background: endColor,
            }}
          />
          {stages.map((s, i) => {
            const isEnd = go && i === endIdx;
            const passed = go && i < endIdx;
            const lit = litStage === s.id;
            const bg = isEnd ? endColor : passed ? "#8B949E" : "#21262D";
            return (
              <span
                key={s.id}
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-500 motion-reduce:transition-none"
                style={{
                  left: `${xs[i]}%`,
                  background: bg,
                  boxShadow: lit ? "0 0 0 4px rgba(240,136,62,0.35)" : "none",
                  transitionDelay: go ? `${i * 300}ms` : "0ms",
                }}
              />
            );
          })}
        </div>
        <div
          className="mt-2 grid text-center text-[11px] leading-tight"
          style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
        >
          {stages.map((s, i) => {
            const isEnd = go && i === endIdx;
            const lit = litStage === s.id;
            return (
              <span
                key={s.id}
                className="px-1"
                style={{ color: lit ? "#F0883E" : isEnd ? endColor : "#8B949E", fontWeight: isEnd ? 600 : 400 }}
              >
                {splitLabel(s.label).map((line, k) => (
                  <span key={k} className="block">
                    {line}
                  </span>
                ))}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pohon dependensi: kerentanan memanjat dari komponennya ke aplikasi.  */
/* Komponen yang tidak terlihat tim tetap "? ? ?" tetapi tetap memerah. */
/* ------------------------------------------------------------------ */

function TreeCard({
  tree,
  variant,
  payload,
  result,
  go,
  token,
  onReplay,
}: {
  tree: TreeConfig;
  variant: Variant;
  payload: Payload;
  result: Result | undefined;
  go: boolean;
  token: string;
  onReplay: () => void;
}) {
  const nodes = tree.nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const removed = new Set(variant.tree?.removed ?? []);
  const visible = variant.tree?.visible ?? "all";
  const isSeen = (n: TreeNode) => n.parent === null || visible === "all" || visible.includes(n.id);

  // Urutan depth-first dan kedalaman tiap node.
  const ordered: TreeNode[] = [];
  const depths = new Map<string, number>();
  const walk = (pid: string | null, depth: number) => {
    if (depth > MAX_DEPTH) return;
    for (const n of nodes) {
      if (n.parent === pid) {
        ordered.push(n);
        depths.set(n.id, depth);
        walk(n.id, depth + 1);
      }
    }
  };
  walk(null, 0);

  // Rantai dari komponen rentan naik ke akar.
  const vulnId = payload.node && byId.has(payload.node) ? payload.node : null;
  const chain: string[] = [];
  let cur: TreeNode | undefined = vulnId ? byId.get(vulnId) : undefined;
  for (let g = 0; cur && g < nodes.length; g++) {
    chain.push(cur.id);
    cur = cur.parent ? byId.get(cur.parent) : undefined;
  }

  const bad = !!result && result.outcome !== "neutralized";
  const cutId =
    result && !bad ? (result.cutAt && chain.includes(result.cutAt) ? result.cutAt : vulnId) : null;
  const cutIdx = cutId ? chain.indexOf(cutId) : -1;
  // Merah = jalur yang ditempuh kerentanan. Hijau = tempat ia dihentikan.
  const redIds = !result ? [] : bad ? chain : chain.slice(0, Math.max(cutIdx, 0));

  const real = ordered.filter((n) => n.parent !== null && !removed.has(n.id));
  const seenCount = real.filter(isSeen).length;
  const o = result ? OUTCOME[result.outcome] : undefined;

  return (
    <div className="rounded-lg border border-[#21262D] bg-[#161B22]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
        <span className="font-medium text-[#E6EDF3]">Peta dependensi</span>
        <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[#F85149]">
          {payload.id.toUpperCase()}
        </span>
        <span>
          Terlihat oleh tim: {seenCount} dari {real.length}
        </span>
        <button
          type="button"
          onClick={onReplay}
          className="ml-auto rounded border border-[#21262D] px-3 py-2 text-xs text-[#8B949E] transition-colors hover:border-[#F0883E] hover:text-[#F0883E]"
        >
          Putar ulang
        </button>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#8B949E]">Skenario</span>
          <span className="min-w-0 break-words rounded border border-[#F85149]/40 bg-[#F85149]/10 px-2 py-1 font-mono text-[#FF7B72]">
            {payload.raw}
          </span>
        </div>

        {/* diberi key token agar pilihan baru dipasang ulang di keadaan awal */}
        <div key={token} className="flex flex-col gap-1.5">
          {ordered.map((n) => {
            const depth = depths.get(n.id) ?? 0;
            const gone = removed.has(n.id);
            const seen = isSeen(n);
            const idx = chain.indexOf(n.id);
            const red = go && redIds.includes(n.id);
            const cut = go && n.id === cutId;
            const tone = red
              ? "border-[#F85149]/60 bg-[#F85149]/20"
              : cut
                ? "border-[#3FB950]/60 bg-[#3FB950]/15"
                : seen
                  ? "border-[#21262D] bg-[#0D1117]"
                  : "border-dashed border-[#30363D] bg-transparent";
            return (
              <div
                key={n.id}
                className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-2.5 py-1.5 text-sm transition-colors duration-500 motion-reduce:transition-none ${tone} ${
                  gone ? "opacity-60" : ""
                }`}
                style={{
                  marginLeft: depth * 14,
                  transitionDelay: red || cut ? `${300 + idx * TREE_STEP_MS}ms` : "0ms",
                }}
              >
                {depth > 0 && (
                  <span aria-hidden="true" className="text-[#30363D]">
                    └
                  </span>
                )}
                {seen ? (
                  <code
                    className={`font-mono text-[13px] ${
                      gone ? "text-[#8B949E] line-through" : "text-[#E6EDF3]"
                    }`}
                  >
                    {n.label}
                  </code>
                ) : (
                  <span className="font-mono text-[13px] text-[#8B949E]">
                    ? ? ?<span className="sr-only"> komponen tidak terlihat oleh tim</span>
                  </span>
                )}
                {seen && n.locked && !gone && (
                  <span className="flex items-center gap-1 text-xs text-[#8B949E]">
                    <LockIcon />
                    tidak bisa diperbarui
                  </span>
                )}
                {seen && n.unused && !gone && <span className="text-xs text-[#8B949E]">tidak dipakai</span>}
                {gone && <span className="text-xs text-[#8B949E]">dihapus</span>}
                <span className="ml-auto flex items-center gap-1.5">
                  {cut && result?.label && (
                    <span className="text-xs font-medium text-[#3FB950]">{result.label}</span>
                  )}
                  {n.id === vulnId && (
                    <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#F85149]">
                      CVE
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        <p className="border-t border-[#21262D] pt-3 text-xs leading-relaxed text-[#8B949E]">
          Merah: jalur kerentanan merambat ke aplikasi. Hijau: titik ia dihentikan. ? ? ?: komponen yang
          tidak terlihat oleh tim. CVE: kerentanan yang sebenarnya ada, terlihat atau tidak.
        </p>

        {result && o ? (
          <div className="space-y-1.5" aria-live="polite">
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${o.cls}`}>
              {result.label ?? o.label}
            </span>
            <p className="text-sm leading-relaxed text-[#C9D1D9]">{result.reason}</p>
          </div>
        ) : (
          <p className="text-sm text-[#8B949E]">Hasil untuk skenario ini belum tersedia di implementasi ini.</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Entry point template                                                */
/* ------------------------------------------------------------------ */

export default function DepTreeSimulation({ config }: { config: DepTreeConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };

  return (
    <SimulationShell
      config={config}
      labels={L}
      controlsTitle="Pilih implementasi, lalu lihat apa yang terjadi pada dependensimu"
      gridClass="lg:items-start"
      leftClass="order-2 lg:order-1"
      rightClass="order-1 space-y-4 lg:order-2"
      rawMono
      renderRight={(c) => (
        <>
          <GatesStrip
            title={L.journey}
            ariaLabel={L.ariaJourney}
            stages={config.stages}
            result={c.result}
            go={c.run}
            litStage={c.step?.stage}
          />
          <TreeCard
            tree={config.tree}
            variant={c.variant}
            payload={c.payload}
            result={c.result}
            go={c.run}
            token={c.token}
            onReplay={c.replay}
          />
        </>
      )}
    />
  );
}
