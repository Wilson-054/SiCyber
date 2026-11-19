"use client";

import SimulationShell, { VizFrame, type SimCtx } from "../SimulationShell";
import { GREEN, RED, alpha, stagger } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";
import { DangerBadge } from "../../../../ui";

type VizKind = "zones" | "dump" | "filename" | "route" | "steps";
type Guard = { id: string; label: string };
type Zone = {
  chip: { label: string; value: string };
  field: string;
  before?: string;
  landed: string;
  fromLabel?: string;
  toLabel?: string;
};
type FileSeg = { t: string; k: "base" | "decoy" | "real" | "junk" };
type Route = {
  from: string;
  via: string;
  data: string;
  app: string;
  evil: string;
  change: string;
};
type Blob = { label: string; text: string; bad?: string; good?: string };
type Payload = BasePayload & {
  viz?: VizKind;
  guard?: string;
  zone?: Zone;
  file?: { name: string; segs: FileSeg[] };
  route?: Route;
  blob?: Blob;
};
type Step = { title: string; text: string; tone: "bad" | "ok" | "stop" | "skip" };
type DumpRow = { user: string; stored: string; read: string };
type Result = BaseResult & {
  stoppedBy?: string;
  steps?: Step[];
  dump?: { mode: "plain" | "decode" | "match" | "opaque"; rows: DumpRow[]; note: string };
};
type Variant = {
  id: string;
  tag: Tag;
  label: string;
  code: string;
  explanation: string;
  guards: string[];
  results: Record<string, Result | undefined>;
};

const DEFAULT_LABELS = {
  list: "Skenario",
  listHint: "(ketuk untuk detail)",
  detail: "Latar skenario",
  allSafe: "Semua {total} skenario berhasil ditahan",
  someBad: "{n} dari {total} skenario berujung bahaya",
  legendBad: "berujung bahaya",
  legendGood: "aman / diterima dengan sah",
  missing: "Hasil untuk skenario ini belum tersedia di implementasi ini.",
  guardTitle: "Penjaga di gerbang",
  guardHint: "ketuk skenario lain untuk mengganti",
  present: "ada",
  absent: "tidak ada",
  stopsThis: "menahan skenario ini",
  shouldStop: "seharusnya menahan ini",
  vizTitle: "Cara kerja serangan",
  vizHint: "ketuk skenario lain untuk mengganti",
  disclaimer:
    "Visualisasi ini menggambarkan konsep, bukan simulasi sistem nyata. Nilai dan nama file hanya contoh.",
};
type Labels = Partial<typeof DEFAULT_LABELS>;

export type BoundaryConfig = {
  guards: Guard[];
  payloads: Payload[];
  variants: Variant[];
  tour?: TourStep[];
  rules?: Rule[];
  labels?: Labels;
};

type PanelProps = {
  variant: Variant;
  guards: Guard[];
  payload: Payload;
  result: Result | undefined;
  animKey: string;
  L: Required<Labels>;
};

function GuardPanel({ variant, guards, payload, result, animKey, L }: PanelProps) {
  const bad = result ? result.outcome !== "neutralized" : false;
  return (
    <div className="flex h-full flex-col rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-muted">
        <span className="font-medium text-fg">{L.guardTitle}</span>
        <DangerBadge>{payload.id.toUpperCase()}</DangerBadge>
        <span>{L.guardHint}</span>
      </div>

      <div key={animKey} className="flex flex-1 flex-col justify-center gap-2 p-4">
        {guards.map((g, i) => {
          const has = variant.guards.includes(g.id);
          const stops = result?.stoppedBy === g.id;
          const missing = bad && !has && payload.guard === g.id;
          let border = "var(--color-line)";
          let bg = "var(--color-bg)";
          if (stops) {
            border = alpha(GREEN, 60);
            bg = alpha(GREEN, 9);
          } else if (missing) {
            border = alpha(RED, 60);
            bg = alpha(RED, 7);
          }
          return (
            <div
              key={g.id}
              className="fx-in flex items-start gap-3 rounded-md border px-3 py-2.5"
              style={{ borderColor: border, backgroundColor: bg, ...stagger(i) }}
            >
              <span
                className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-bg"
                style={{ backgroundColor: has ? GREEN : "var(--color-line-strong)" }}
                aria-hidden="true"
              >
                {has ? "✓" : "–"}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm ${has ? "text-fg" : "text-muted"}`}>{g.label}</p>
                {stops && <p className="mt-0.5 text-xs text-ok">{L.stopsThis}</p>}
                {missing && <p className="mt-0.5 text-xs text-danger-soft">{L.shouldStop}</p>}
              </div>
              <span className={`shrink-0 text-xs ${has ? "text-ok" : "text-muted"}`}>
                {has ? L.present : L.absent}
              </span>
            </div>
          );
        })}
        <p className="pt-1 text-[11px] leading-relaxed text-muted">{L.disclaimer}</p>
      </div>
    </div>
  );
}

const CAPTION = "text-sm leading-relaxed";
const SMALL = "text-xs text-muted";

/* Semua visualisasi di bawah menampilkan keadaan akhir. Bagian-bagiannya muncul berurutan
   lewat .fx-in + stagger(); tidak ada timer atau state animasi. */

function ZonesViz({ payload, result, guards }: PanelProps) {
  const z = payload.zone;
  if (!z || !result) {
    return <p className="text-sm text-muted">Skenario ini tidak punya animasi zona.</p>;
  }
  const bad = result.outcome !== "neutralized";
  const stopper = guards.find((g) => g.id === result.stoppedBy);
  const ideal = guards.find((g) => g.id === payload.guard);
  const crossed = !result.stoppedBy;
  const gateText = stopper
    ? stopper.label
    : ideal
      ? `${ideal.label} (tidak ada)`
      : "Tidak ada penjaga khusus, kiriman ini memang sah";
  const x = crossed ? 77 : 23; // kiriman berakhir di zona tepercaya bila lolos, kembali ke asalnya bila ditahan
  const tone = bad ? "var(--color-danger-soft)" : GREEN;
  const before = z.before ?? "tidak ada perubahan";
  const right = crossed ? z.landed : `${before} (tetap utuh)`;
  const rightColor = crossed ? tone : GREEN;

  return (
    <div className="space-y-3">
      <div className="relative h-60" aria-hidden="true">
        <div className="absolute bottom-0 left-0 top-0 w-[44%] rounded-md border border-dashed border-danger/40 bg-danger/5 p-2">
          <span className="text-[10px] uppercase tracking-wide text-danger">
            {z.fromLabel ?? "Zona tidak tepercaya"}
          </span>
        </div>
        <div className="absolute bottom-0 right-0 top-0 flex w-[44%] flex-col rounded-md border border-ok/40 bg-ok/5 p-2">
          <span className="text-[10px] uppercase tracking-wide text-ok">{z.toLabel ?? "Zona tepercaya"}</span>
          <div className="mt-auto">
            <p className="break-words text-[11px] text-muted">{z.field}</p>
            <p className="fx-in break-words font-mono text-xs" style={{ color: rightColor, ...stagger(3) }}>
              {right}
            </p>
          </div>
        </div>

        <div className="absolute bottom-0 left-1/2 top-0 w-1.5 -translate-x-1/2 rounded bg-line-strong" />
        <div
          className="fx-in absolute left-1/2 top-[30%] h-10 w-3 -translate-x-1/2 -translate-y-1/2 rounded-sm border"
          style={{
            backgroundColor: stopper ? GREEN : "var(--color-bg)",
            borderColor: stopper ? GREEN : RED,
            borderStyle: stopper ? "solid" : "dashed",
            ...stagger(1),
          }}
        />

        <div
          className="fx-in absolute top-[30%] max-w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-md border bg-surface px-2 py-1.5"
          style={{ left: `${x}%`, borderColor: alpha(bad ? RED : GREEN, 53), ...stagger(2) }}
        >
          <p className="break-words text-[10px] leading-tight text-muted">{z.chip.label}</p>
          <p className="break-words font-mono text-xs" style={{ color: tone }}>
            {z.chip.value}
          </p>
        </div>
      </div>

      <p className="text-xs" style={{ color: stopper ? GREEN : "var(--color-danger-soft)" }}>
        Gerbang: {gateText}
      </p>
      <p className={`${CAPTION} fx-in`} style={{ color: tone, ...stagger(4) }}>
        {stopper
          ? "Gerbang menahannya, jadi isi zona tepercaya tidak berubah."
          : bad
            ? "Kiriman dari luar menembus gerbang dan mengubah isi zona tepercaya."
            : "Kiriman sah diterima dan diproses sebagaimana mestinya."}
      </p>
    </div>
  );
}

function DumpViz({ result }: PanelProps) {
  const dump = result?.dump;
  if (!dump) return <p className="text-sm text-muted">Skenario ini tidak punya tabel untuk dibaca.</p>;

  const counts = new Map<string, number>();
  for (const r of dump.rows) counts.set(r.stored, (counts.get(r.stored) ?? 0) + 1);
  const readable = dump.mode !== "opaque";
  const color = readable ? "var(--color-danger-soft)" : GREEN;
  const tint = readable ? RED : GREEN;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-1.5 font-mono text-xs">
        <span className={`${SMALL} font-sans`}>Pengguna</span>
        <span className={`${SMALL} font-sans`}>Tersimpan di database</span>
        <span className={`${SMALL} font-sans`}>
          {dump.mode === "decode" ? "Setelah di-decode" : "Yang dibaca penyerang"}
        </span>
        {dump.rows.map((r, i) => {
          const dup = (counts.get(r.stored) ?? 0) > 1 && dump.mode === "match";
          return (
            <div key={i} className="contents">
              <span className="fx-in py-1 text-fg-soft" style={stagger(i, 150)}>
                {r.user}
              </span>
              <span
                className="fx-in min-w-0 break-all rounded border px-2 py-1 text-fg-soft"
                style={{
                  borderColor: dup ? alpha(RED, 53) : "var(--color-line-strong)",
                  backgroundColor: dup ? alpha(RED, 7) : "var(--color-bg)",
                  ...stagger(i, 150),
                }}
              >
                {r.stored}
              </span>
              <span
                className="fx-in min-w-0 break-all rounded border px-2 py-1"
                style={{
                  borderColor: alpha(tint, 40),
                  backgroundColor: alpha(tint, 9),
                  color,
                  ...stagger(i, 150, 300),
                }}
              >
                {r.read}
              </span>
            </div>
          );
        })}
      </div>
      <p className={`${CAPTION} fx-in`} style={{ color, ...stagger(dump.rows.length, 150, 300) }}>
        {dump.note}
      </p>
    </div>
  );
}

const SEG_STYLE: Record<FileSeg["k"], string> = {
  base: "var(--color-fg-soft)",
  decoy: "var(--color-accent)",
  real: "var(--color-danger-soft)",
  junk: "var(--color-muted)",
};
const TONE_COLOR: Record<Step["tone"], string> = {
  bad: RED,
  ok: GREEN,
  stop: GREEN,
  skip: "var(--color-line-strong)",
};

function StepList({ steps }: { steps: Step[] }) {
  return (
    <div className="border-l-2 border-line pl-4">
      {steps.map((s, i) => {
        const skip = s.tone === "skip";
        return (
          <div key={i} className="fx-in relative pb-3 last:pb-0" style={stagger(i, 250)}>
            <span
              className="absolute -left-[1.4rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-surface"
              style={{ backgroundColor: TONE_COLOR[s.tone] }}
              aria-hidden="true"
            />
            <p className={`text-xs font-medium ${skip ? "text-muted" : "text-fg"}`}>{s.title}</p>
            <p className={`text-sm leading-relaxed ${skip ? "text-muted" : "text-fg-soft"}`}>{s.text}</p>
          </div>
        );
      })}
    </div>
  );
}

function FilenameViz({ payload, result }: PanelProps) {
  const steps = result?.steps ?? [];
  const file = payload.file;
  if (!file || !result) {
    return <p className="text-sm text-muted">Skenario ini tidak punya nama file untuk dibedah.</p>;
  }
  const last = steps[steps.length - 1];
  const lastColor = result.outcome === "neutralized" ? GREEN : "var(--color-danger-soft)";

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>Nama file dari penyerang</p>
        <div className="break-all rounded border border-line-strong bg-bg px-3 py-2 font-mono text-sm">
          {file.segs.map((s, i) => (
            <span
              key={i}
              style={{
                color: SEG_STYLE[s.k],
                textDecoration: s.k === "decoy" ? "underline" : "none",
                opacity: s.k === "junk" ? 0.8 : 1,
              }}
            >
              {s.t}
            </span>
          ))}
        </div>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
          <span style={{ color: SEG_STYLE.decoy }}>oranye: yang dilihat pengecekan</span>
          <span style={{ color: SEG_STYLE.real }}>merah: yang akhirnya dipakai server</span>
        </p>
      </div>

      <StepList steps={steps} />

      {last && (
        <p className={`${CAPTION} fx-in`} style={{ color: lastColor, ...stagger(steps.length, 250) }}>
          {result.outcome === "neutralized"
            ? "Tidak ada kode penyerang yang berjalan di server."
            : "Berkas penyerang berjalan sebagai program di server."}
        </p>
      )}
    </div>
  );
}

function StepsViz({ payload, result }: PanelProps) {
  const steps = result?.steps ?? [];
  if (!result || steps.length === 0) {
    return <p className="text-sm text-muted">Skenario ini tidak punya langkah untuk diperlihatkan.</p>;
  }
  const blob = payload.blob;
  const bad = result.outcome !== "neutralized";
  const caption = bad
    ? (blob?.bad ?? "Data dari luar diproses sebelum keasliannya terbukti.")
    : (blob?.good ?? "Data ditolak atau diperiksa sebelum diproses.");

  return (
    <div className="space-y-3">
      {blob && (
        <div>
          <p className={`mb-1.5 ${SMALL}`}>{blob.label}</p>
          <div className="break-all rounded border border-line-strong bg-bg px-3 py-2 font-mono text-sm text-fg-soft">
            {blob.text}
          </div>
        </div>
      )}
      <StepList steps={steps} />
      <p
        className={`${CAPTION} fx-in`}
        style={{ color: bad ? "var(--color-danger-soft)" : GREEN, ...stagger(steps.length, 250) }}
      >
        {caption}
      </p>
    </div>
  );
}

function RouteViz({ payload, result, guards }: PanelProps) {
  const r = payload.route;
  if (!r || !result) {
    return <p className="text-sm text-muted">Skenario ini tidak punya rute untuk digambarkan.</p>;
  }
  const bad = result.outcome !== "neutralized";
  const stopper = guards.find((g) => g.id === result.stoppedBy);
  const ideal = guards.find((g) => g.id === payload.guard);
  const tone = bad ? "var(--color-danger-soft)" : GREEN;

  const viaNote = stopper ? `${stopper.label}: perubahan ditolak` : bad ? r.change : "tidak ada yang berubah";
  const viaColor = stopper || !bad ? GREEN : "var(--color-danger-soft)";

  // Panah menyala hanya pada jalur yang benar-benar ditempuh.
  const arrow = (color: string | null) => (
    <span className="text-lg leading-none" style={{ color: color ?? "var(--color-line-strong)" }}>
      →
    </span>
  );

  return (
    <div className="space-y-3">
      <div
        className="fx-in rounded-md border bg-bg px-3 py-2"
        style={{ borderColor: bad ? alpha(RED, 53) : "var(--color-line-strong)" }}
      >
        <p className="text-[10px] uppercase tracking-wide text-muted">Data yang dikirim</p>
        <p className="break-words font-mono text-sm" style={{ color: tone }}>
          {r.data}
        </p>
      </div>

      <div
        className="fx-in grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.3fr)_auto_minmax(0,1.1fr)] items-stretch gap-x-2"
        style={stagger(1)}
        aria-hidden="true"
      >
        <div className="self-center rounded-md border border-line-strong bg-bg p-2 text-xs text-fg-soft">
          {r.from}
        </div>
        <div className="flex items-center">{arrow("var(--color-fg-soft)")}</div>
        <div
          className="self-center rounded-md border bg-bg p-2 text-xs text-fg-soft"
          style={{ borderColor: stopper ? GREEN : bad ? RED : GREEN }}
        >
          <p className="text-[10px] uppercase tracking-wide text-muted">Dimuat dari luar</p>
          <p className="break-words">{r.via}</p>
          <p className="mt-1 break-words text-[11px]" style={{ color: viaColor }}>
            {viaNote}
          </p>
        </div>
        <div className="flex flex-col justify-around">
          {arrow(bad ? null : GREEN)}
          {arrow(bad ? RED : null)}
        </div>
        <div className="flex flex-col gap-2">
          <div
            className="rounded-md border border-dashed p-2 text-xs text-fg-soft"
            style={{
              borderColor: bad ? alpha(GREEN, 40) : GREEN,
              backgroundColor: alpha(GREEN, bad ? 5 : 9),
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-ok">Tujuan seharusnya</p>
            <p className="break-words">{r.app}</p>
          </div>
          <div
            className="rounded-md border border-dashed p-2 text-xs text-fg-soft"
            style={{
              borderColor: bad ? RED : alpha(RED, 40),
              backgroundColor: alpha(RED, bad ? 9 : 5),
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-danger">Tujuan penyerang</p>
            <p className="break-words">{r.evil}</p>
          </div>
        </div>
      </div>

      {!stopper && ideal && bad && (
        <p className="text-xs text-danger-soft">Penjaga yang seharusnya ada: {ideal.label}</p>
      )}
      <p className={`${CAPTION} fx-in`} style={{ color: tone, ...stagger(2) }}>
        {stopper
          ? "Bagian dari luar tidak lolos pemeriksaan, jadi data tetap sampai ke tujuan yang benar."
          : bad
            ? "Bagian dari luar mengubah tujuan data, dan data sampai ke penyerang."
            : "Tidak ada yang berubah, data sampai ke tujuan yang benar."}
      </p>
    </div>
  );
}

// Jenis visualisasi: yang tertulis di payload, atau ditebak dari data yang tersedia.
function vizKindOf(payload: Payload): VizKind {
  if (payload.viz) return payload.viz;
  if (payload.file) return "filename";
  if (payload.route) return "route";
  if (payload.zone) return "zones";
  if (payload.blob) return "steps";
  return "dump";
}

const VIZ: Record<VizKind, (props: PanelProps) => React.JSX.Element> = {
  zones: ZonesViz,
  dump: DumpViz,
  filename: FilenameViz,
  route: RouteViz,
  steps: StepsViz,
};

function VizPanel(props: PanelProps & { onReplay: () => void }) {
  const { payload, result, animKey, L, onReplay } = props;
  const Viz = VIZ[vizKindOf(payload)] ?? ZonesViz; // nilai viz tak dikenal jatuh ke zona, seperti sebelumnya

  return (
    <VizFrame title={L.vizTitle} hint={L.vizHint} payloadId={payload.id} animKey={animKey} onReplay={onReplay}>
      {result ? <Viz {...props} /> : <p className="text-sm text-muted">{L.missing}</p>}
    </VizFrame>
  );
}

export default function BoundarySimulation({ config }: { config: BoundaryConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };
  const panel = (c: SimCtx<BoundaryConfig>): PanelProps => ({
    variant: c.variant,
    guards: config.guards,
    payload: c.payload,
    result: c.result,
    animKey: c.animKey,
    L,
  });

  return (
    <SimulationShell
      config={config}
      labels={L}
      controlsTitle="Pilih implementasi, lalu lihat apa yang terjadi"
      gridClass="lg:items-stretch"
      rightClass="lg:sticky lg:top-6 lg:self-start"
      renderBelow={(c) => <GuardPanel {...panel(c)} />}
      renderRight={(c) => <VizPanel {...panel(c)} onReplay={c.replay} />}
    />
  );
}
