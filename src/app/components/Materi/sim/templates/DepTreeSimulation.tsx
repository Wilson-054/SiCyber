"use client";

import SimulationShell from "../SimulationShell";
import { LockIcon } from "../icons";
import { splitLabel } from "../format";
import { ACCENT, OUTCOME, alpha, stagger } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";
import { DangerBadge } from "../../../../ui";

type Stage = { id: string; label: string };
type Payload = BasePayload & { node?: string };
type Result = BaseResult & { stoppedAt: string | null; cutAt?: string };
type TreeNode = {
  id: string;
  label: string;
  parent: string | null;
  locked?: boolean;
  unused?: boolean;
};
type TreeConfig = { nodes: TreeNode[] };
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

const MAX_DEPTH = 6;

function GatesStrip({
  title,
  ariaLabel,
  stages,
  result,
  litStage,
}: {
  title: string;
  ariaLabel: string;
  stages: Stage[];
  result: Result | undefined;
  litStage?: string;
}) {
  const n = stages.length;
  const xs = stages.map((_, i) => ((i + 0.5) / n) * 100);

  let endIdx = -1;
  if (result) {
    const idx = result.stoppedAt === null ? n - 1 : stages.findIndex((s) => s.id === result.stoppedAt);
    endIdx = idx >= 0 ? idx : n - 1;
  }
  const endColor = result ? (OUTCOME[result.outcome]?.color ?? "var(--color-muted)") : "var(--color-muted)";
  const span = xs[n - 1] - xs[0];
  const fill = endIdx > 0 ? ((xs[endIdx] - xs[0]) / span) * 100 : 0;

  return (
    <div className="fx-in rounded-lg border border-line bg-surface p-4">
      <p className="mb-3 text-sm font-medium text-fg">{title}</p>
      <div role="img" aria-label={ariaLabel}>
        <div className="relative h-5">
          <div
            className="absolute top-1/2 h-px -translate-y-1/2 bg-line-strong"
            style={{ left: `${xs[0]}%`, width: `${span}%` }}
          />
          <div
            className="absolute top-1/2 h-0.5 -translate-y-1/2"
            style={{ left: `${xs[0]}%`, width: `${(fill / 100) * span}%`, background: endColor }}
          />
          {stages.map((s, i) => {
            const isEnd = i === endIdx;
            const passed = i < endIdx;
            const lit = litStage === s.id;
            const bg = isEnd ? endColor : passed ? "var(--color-muted)" : "var(--color-line)";
            return (
              <span
                key={s.id}
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  left: `${xs[i]}%`,
                  background: bg,
                  boxShadow: lit ? `0 0 0 4px ${alpha(ACCENT, 35)}` : "none",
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
            const isEnd = i === endIdx;
            const lit = litStage === s.id;
            return (
              <span
                key={s.id}
                className="px-1"
                style={{ color: lit ? "var(--color-accent)" : isEnd ? endColor : "var(--color-muted)", fontWeight: isEnd ? 600 : 400 }}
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

function TreeCard({
  tree,
  variant,
  payload,
  result,
  animKey,
  onReplay,
}: {
  tree: TreeConfig;
  variant: Variant;
  payload: Payload;
  result: Result | undefined;
  animKey: string;
  onReplay: () => void;
}) {
  const nodes = tree.nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const removed = new Set(variant.tree?.removed ?? []);
  const visible = variant.tree?.visible ?? "all";
  const isSeen = (n: TreeNode) => n.parent === null || visible === "all" || visible.includes(n.id);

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
  const redIds = !result ? [] : bad ? chain : chain.slice(0, Math.max(cutIdx, 0));

  const real = ordered.filter((n) => n.parent !== null && !removed.has(n.id));
  const seenCount = real.filter(isSeen).length;
  const o = result ? OUTCOME[result.outcome] : undefined;

  return (
    <div className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted">
        <span className="font-medium text-fg">Peta dependensi</span>
        <DangerBadge>
          {payload.id.toUpperCase()}
        </DangerBadge>
        <span>
          Terlihat oleh tim: {seenCount} dari {real.length}
        </span>
        <button
          type="button"
          onClick={onReplay}
          className="ml-auto rounded border border-line px-3 py-2 text-xs text-muted transition-colors hover:border-accent hover:text-accent"
        >
          Putar ulang
        </button>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Skenario</span>
          <span className="min-w-0 break-words rounded border border-danger/40 bg-danger/10 px-2 py-1 font-mono text-danger-soft">
            {payload.raw}
          </span>
        </div>

        <div key={animKey} className="flex flex-col gap-1.5">
          {ordered.map((n, row) => {
            const depth = depths.get(n.id) ?? 0;
            const gone = removed.has(n.id);
            const seen = isSeen(n);
            const red = redIds.includes(n.id);
            const cut = n.id === cutId;
            const tone = red
              ? "border-danger/60 bg-danger/20"
              : cut
                ? "border-ok/60 bg-ok/15"
                : seen
                  ? "border-line bg-bg"
                  : "border-dashed border-line-strong bg-transparent";
            return (
              <div
                key={n.id}
                className={`fx-in flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-2.5 py-1.5 text-sm ${tone} ${
                  gone ? "opacity-60" : ""
                }`}
                style={{ marginLeft: depth * 14, ...stagger(row, 60) }}
              >
                {depth > 0 && (
                  <span aria-hidden="true" className="text-line-strong">
                    └
                  </span>
                )}
                {seen ? (
                  <code
                    className={`font-mono text-[13px] ${
                      gone ? "text-muted line-through" : "text-fg"
                    }`}
                  >
                    {n.label}
                  </code>
                ) : (
                  <span className="font-mono text-[13px] text-muted">
                    ? ? ?<span className="sr-only"> komponen tidak terlihat oleh tim</span>
                  </span>
                )}
                {seen && n.locked && !gone && (
                  <span className="flex items-center gap-1 text-xs text-muted">
                    <LockIcon />
                    tidak bisa diperbarui
                  </span>
                )}
                {seen && n.unused && !gone && <span className="text-xs text-muted">tidak dipakai</span>}
                {gone && <span className="text-xs text-muted">dihapus</span>}
                <span className="ml-auto flex items-center gap-1.5">
                  {cut && result?.label && (
                    <span className="text-xs font-medium text-ok">{result.label}</span>
                  )}
                  {n.id === vulnId && (
                    <DangerBadge className="text-[10px]">
                      CVE
                    </DangerBadge>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        <p className="border-t border-line pt-3 text-xs leading-relaxed text-muted">
          Merah: jalur kerentanan merambat ke aplikasi. Hijau: titik ia dihentikan. ? ? ?: komponen yang
          tidak terlihat oleh tim. CVE: kerentanan yang sebenarnya ada, terlihat atau tidak.
        </p>

        {result && o ? (
          <div className="space-y-1.5" aria-live="polite">
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${o.cls}`}>
              {result.label ?? o.label}
            </span>
            <p className="text-sm leading-relaxed text-fg-soft">{result.reason}</p>
          </div>
        ) : (
          <p className="text-sm text-muted">Hasil untuk skenario ini belum tersedia di implementasi ini.</p>
        )}
      </div>
    </div>
  );
}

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
            key={`gates:${c.animKey}`}
            title={L.journey}
            ariaLabel={L.ariaJourney}
            stages={config.stages}
            result={c.result}
            litStage={c.step?.stage}
          />
          <TreeCard
            tree={config.tree}
            variant={c.variant}
            payload={c.payload}
            result={c.result}
            animKey={c.animKey}
            onReplay={c.replay}
          />
        </>
      )}
    />
  );
}