"use client";

import SimulationShell, { VizFrame, type SimCtx } from "../SimulationShell";
import { GREEN, RED, SOFT_RED, alpha, stagger } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";
import { Card, DangerBadge, PanelHeader } from "../../../../ui";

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
    "Visualisasi ini menggambarkan konsep",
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

/* ---- Bantuan bersama ---- */

// Persen transparansi untuk alpha().
const BORDER_STRONG = 60;
const BORDER = 53;
const BORDER_SOFT = 40;
const FILL = 9;
const FILL_SOFT = 7;
const FILL_FAINT = 5;

// Hasil di gerbang: "stopped" ditahan, "bad" lolos dan berbahaya, "ok" lolos dan sah.
type Verdict = "stopped" | "bad" | "ok";
type Gate = {
  verdict: Verdict;
  bad: boolean; // skenario berujung bahaya
  stopper?: Guard; // penjaga yang menahan
  ideal?: Guard; // penjaga yang seharusnya ada
  crossed: boolean; // data lolos gerbang
  tone: string; // merah bila bahaya, hijau bila aman
};

function getGate(result: Result, payload: Payload, guards: Guard[]): Gate {
  const bad = result.outcome !== "neutralized";
  const stopper = guards.find((g) => g.id === result.stoppedBy);
  let verdict: Verdict = "ok";
  if (stopper) verdict = "stopped";
  else if (bad) verdict = "bad";
  return {
    verdict,
    bad,
    stopper,
    ideal: guards.find((g) => g.id === payload.guard),
    crossed: !result.stoppedBy,
    tone: bad ? SOFT_RED : GREEN,
  };
}

function gateLabel(gate: Gate): string {
  if (gate.stopper) return gate.stopper.label;
  if (gate.ideal) return `${gate.ideal.label} (tidak ada)`;
  return "Tidak ada penjaga khusus, kiriman ini memang sah";
}

// Cap kecil berbingkai ("DITOLAK", "LOLOS", ...). Muncul dengan fx-in setelah `delay` ms.
function Stamp({ text, color, delay = 0 }: { text: string; color: string; delay?: number }) {
  return (
    <span
      className="fx-in inline-block rounded border bg-surface px-1.5 py-0.5 text-[10px] font-semibold tracking-wide"
      style={{ color, borderColor: alpha(color, BORDER), ...stagger(0, 0, delay) }}
    >
      {text}
    </span>
  );
}

/* ---- Panel 1: penjaga di batas ---- */

type GuardPanelProps = {
  variant: Variant;
  guards: Guard[];
  payload: Payload;
  result: Result | undefined;
  animKey: string;
  L: Required<Labels>;
};

function GuardPanel({ variant, guards, payload, result, animKey, L }: GuardPanelProps) {
  const bad = result ? result.outcome !== "neutralized" : false;
  return (
    <Card className="flex h-full flex-col">
      <PanelHeader>
        <span className="font-medium text-fg">{L.guardTitle}</span>
        <DangerBadge>{payload.id.toUpperCase()}</DangerBadge>
        <span>{L.guardHint}</span>
      </PanelHeader>

      <div key={animKey} className="flex flex-1 flex-col justify-center gap-2 p-4">
        {guards.map((g, i) => {
          const has = variant.guards.includes(g.id);
          const stops = result?.stoppedBy === g.id;
          const missing = bad && !has && payload.guard === g.id;
          let border = "var(--color-line)";
          let bg = "var(--color-bg)";
          if (stops) {
            border = alpha(GREEN, BORDER_STRONG);
            bg = alpha(GREEN, FILL);
          } else if (missing) {
            border = alpha(RED, BORDER_STRONG);
            bg = alpha(RED, FILL_SOFT);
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
    </Card>
  );
}

/* ---- Panel 2: satu visualisasi per skenario ---- */

// `result` pasti ada: VizPanel menampilkan pesan "belum tersedia" sebelum memanggil visualisasi.
type VizProps = { payload: Payload; result: Result; guards: Guard[] };

const CAPTION = "text-sm leading-relaxed";
const SMALL = "text-xs text-muted";
const STEP_MS = 500; // jeda antar langkah

/* zones: kotak data menuju gerbang, lalu menyeberang (fx-cross) atau memantul (fx-bounce) */

const ARRIVE_MS = 1000; // harus sama dengan durasi .fx-cross dan .fx-bounce di fx.css

const ZONE_TEXT: Record<Verdict, { stamp: string; caption: string }> = {
  stopped: { stamp: "DITOLAK", caption: "Gerbang menahannya, jadi isi zona tepercaya tidak berubah." },
  bad: { stamp: "LOLOS", caption: "Kiriman dari luar menembus gerbang dan mengubah isi zona tepercaya." },
  ok: { stamp: "DITERIMA", caption: "Kiriman sah diterima dan diproses sebagaimana mestinya." },
};

function ZonesViz({ payload, result, guards }: VizProps) {
  const z = payload.zone;
  if (!z) return <p className="text-sm text-muted">Skenario ini tidak punya animasi zona.</p>;

  const gate = getGate(result, payload, guards);
  const text = ZONE_TEXT[gate.verdict];
  const before = z.before ?? "tidak ada perubahan";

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
          <div className="mt-auto space-y-0.5">
            <p className="break-words text-[11px] text-muted">{z.field}</p>
            {gate.crossed ? (
              <>
                <p className="break-words font-mono text-xs text-muted">{before}</p>
                {/* isi baru muncul setelah kotak data tiba */}
                <p
                  className="fx-in break-words font-mono text-xs"
                  style={{ color: gate.tone, ...stagger(0, 0, ARRIVE_MS) }}
                >
                  {z.landed}
                </p>
              </>
            ) : (
              <p className="break-words font-mono text-xs" style={{ color: GREEN }}>
                {before} (tetap utuh)
              </p>
            )}
          </div>
        </div>

        {/* tembok dan gerbangnya */}
        <div className="absolute bottom-0 left-1/2 top-0 w-1.5 -translate-x-1/2 rounded bg-line-strong" />
        <div
          className="absolute left-1/2 top-[30%] h-10 w-3 -translate-x-1/2 -translate-y-1/2 rounded-sm border"
          style={{
            backgroundColor: gate.stopper ? GREEN : "var(--color-bg)",
            borderColor: gate.stopper ? GREEN : RED,
            borderStyle: gate.stopper ? "solid" : "dashed",
          }}
        />
        <div className="absolute left-1/2 top-[58%] -translate-x-1/2">
          <Stamp text={text.stamp} color={gate.tone} delay={ARRIVE_MS} />
        </div>

        {/* kotak data: lolos berakhir di left 77%, ditolak kembali ke left 23% (animasinya di fx.css) */}
        <div
          className={`${gate.crossed ? "fx-cross" : "fx-bounce"} absolute top-[30%] max-w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-md border bg-surface px-2 py-1.5`}
          style={{
            left: gate.crossed ? "77%" : "23%",
            borderColor: alpha(gate.bad ? RED : GREEN, BORDER),
          }}
        >
          <p className="break-words text-[10px] leading-tight text-muted">{z.chip.label}</p>
          <p className="break-words font-mono text-xs" style={{ color: gate.tone }}>
            {z.chip.value}
          </p>
        </div>
      </div>

      <p className="text-xs" style={{ color: gate.stopper ? GREEN : SOFT_RED }}>
        Gerbang: {gateLabel(gate)}
      </p>
      <p className={`${CAPTION} fx-in`} style={{ color: gate.tone, ...stagger(0, 0, ARRIVE_MS + 300) }}>
        {text.caption}
      </p>
    </div>
  );
}

/* dump: yang dibaca penyerang dari tabel yang bocor */

function DumpViz({ result }: VizProps) {
  const dump = result.dump;
  if (!dump) return <p className="text-sm text-muted">Skenario ini tidak punya tabel untuk dibaca.</p>;

  // Nilai tersimpan yang kembar menandakan password yang sama.
  const counts = new Map<string, number>();
  for (const r of dump.rows) counts.set(r.stored, (counts.get(r.stored) ?? 0) + 1);
  const readable = dump.mode !== "opaque";
  const color = readable ? SOFT_RED : GREEN;
  const tint = readable ? RED : GREEN;

  return (
    <div className="space-y-3">
      {/* "contents" membuat pembungkus baris tidak membentuk kotak, jadi tiga sel di dalamnya tetap kolom grid. */}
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
                  borderColor: dup ? alpha(RED, BORDER) : "var(--color-line-strong)",
                  backgroundColor: dup ? alpha(RED, FILL_SOFT) : "var(--color-bg)",
                  ...stagger(i, 150),
                }}
              >
                {r.stored}
              </span>
              <span
                className="fx-in min-w-0 break-all rounded border px-2 py-1"
                style={{
                  borderColor: alpha(tint, BORDER_SOFT),
                  backgroundColor: alpha(tint, FILL),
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

/* filename dan steps: urutan langkah adalah pelajarannya */

const SEG_STYLE: Record<FileSeg["k"], string> = {
  base: "var(--color-fg-soft)",
  decoy: "var(--color-accent)",
  real: SOFT_RED,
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
          <div key={i} className="fx-in relative pb-3 last:pb-0" style={stagger(i, STEP_MS)}>
            <span
              className="absolute -left-[1.4rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-surface"
              style={{ backgroundColor: TONE_COLOR[s.tone] }}
              aria-hidden="true"
            />
            <p className={`text-xs font-medium ${skip ? "text-muted" : "text-fg"}`}>
              {s.title} {s.tone === "stop" && <Stamp text="DITOLAK" color={GREEN} delay={i * STEP_MS} />}
            </p>
            <p className={`text-sm leading-relaxed ${skip ? "text-muted" : "text-fg-soft"}`}>{s.text}</p>
          </div>
        );
      })}
    </div>
  );
}

function FilenameViz({ payload, result }: VizProps) {
  const steps = result.steps ?? [];
  const file = payload.file;
  if (!file) return <p className="text-sm text-muted">Skenario ini tidak punya nama file untuk dibedah.</p>;

  const safe = result.outcome === "neutralized";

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

      {steps.length > 0 && (
        <p
          className={`${CAPTION} fx-in`}
          style={{ color: safe ? GREEN : SOFT_RED, ...stagger(steps.length, STEP_MS) }}
        >
          {safe
            ? "Tidak ada kode penyerang yang berjalan di server."
            : "Berkas penyerang berjalan sebagai program di server."}
        </p>
      )}
    </div>
  );
}

function StepsViz({ payload, result }: VizProps) {
  const steps = result.steps ?? [];
  if (steps.length === 0) {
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
        style={{ color: bad ? SOFT_RED : GREEN, ...stagger(steps.length, STEP_MS) }}
      >
        {caption}
      </p>
    </div>
  );
}

/* route: skrip atau pemetaan jahat membelokkan data ke tempat yang salah */

const ROUTE_CAPTION: Record<Verdict, string> = {
  stopped: "Bagian dari luar tidak lolos pemeriksaan, jadi data tetap sampai ke tujuan yang benar.",
  bad: "Bagian dari luar mengubah tujuan data, dan data sampai ke penyerang.",
  ok: "Tidak ada yang berubah, data sampai ke tujuan yang benar.",
};

// Panah menyala hanya di jalur yang ditempuh (color = null berarti jalur tidak dipakai).
function Arrow({ color, order }: { color: string | null; order: number }) {
  if (!color) {
    return (
      <span className="text-lg leading-none" style={{ color: "var(--color-line-strong)" }}>
        →
      </span>
    );
  }
  return (
    <span className="fx-in text-lg leading-none" style={{ color, ...stagger(order, STEP_MS) }}>
      →
    </span>
  );
}

function RouteViz({ payload, result, guards }: VizProps) {
  const r = payload.route;
  if (!r) return <p className="text-sm text-muted">Skenario ini tidak punya rute untuk digambarkan.</p>;

  const gate = getGate(result, payload, guards);
  const hijacked = gate.verdict === "bad"; // data benar-benar dibelokkan

  let viaNote = "tidak ada yang berubah";
  if (gate.stopper) viaNote = `${gate.stopper.label}: perubahan ditolak`;
  else if (hijacked) viaNote = r.change;

  // Urutan muncul: 0 data, 1 pengirim, 2 bagian dari luar, 3 tujuan, 4 keterangan.
  return (
    <div className="space-y-3">
      <div
        className="fx-in rounded-md border bg-bg px-3 py-2"
        style={{ borderColor: gate.bad ? alpha(RED, BORDER) : "var(--color-line-strong)" }}
      >
        <p className="text-[10px] uppercase tracking-wide text-muted">Data yang dikirim</p>
        <p className="break-words font-mono text-sm" style={{ color: gate.tone }}>
          {r.data}
        </p>
      </div>

      {/* Lima kolom: pengirim, panah, bagian dari luar, panah (atas: benar, bawah: jahat), tujuan. */}
      <div
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.3fr)_auto_minmax(0,1.1fr)] items-stretch gap-x-2"
        aria-hidden="true"
      >
        <div
          className="fx-in self-center rounded-md border border-line-strong bg-bg p-2 text-xs text-fg-soft"
          style={stagger(1, STEP_MS)}
        >
          {r.from}
        </div>
        <div className="flex items-center">
          <Arrow color="var(--color-fg-soft)" order={1} />
        </div>
        <div
          className="fx-in self-center rounded-md border bg-bg p-2 text-xs text-fg-soft"
          style={{ borderColor: hijacked ? RED : GREEN, ...stagger(2, STEP_MS) }}
        >
          <p className="text-[10px] uppercase tracking-wide text-muted">Dimuat dari luar</p>
          <p className="break-words">{r.via}</p>
          <p className="mt-1 break-words text-[11px]" style={{ color: hijacked ? SOFT_RED : GREEN }}>
            {viaNote}
          </p>
          {gate.stopper && (
            <div className="mt-1">
              <Stamp text="DITOLAK" color={GREEN} delay={2 * STEP_MS} />
            </div>
          )}
        </div>
        <div className="flex flex-col justify-around">
          <Arrow color={hijacked ? null : GREEN} order={3} />
          <Arrow color={hijacked ? RED : null} order={3} />
        </div>
        <div className="flex flex-col gap-2">
          <div
            className="fx-in rounded-md border border-dashed p-2 text-xs text-fg-soft"
            style={{
              borderColor: hijacked ? alpha(GREEN, BORDER_SOFT) : GREEN,
              backgroundColor: alpha(GREEN, hijacked ? FILL_FAINT : FILL),
              ...stagger(3, STEP_MS),
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-ok">Tujuan seharusnya</p>
            <p className="break-words">{r.app}</p>
          </div>
          <div
            className="fx-in rounded-md border border-dashed p-2 text-xs text-fg-soft"
            style={{
              borderColor: hijacked ? RED : alpha(RED, BORDER_SOFT),
              backgroundColor: alpha(RED, hijacked ? FILL : FILL_FAINT),
              ...stagger(3, STEP_MS),
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-danger">Tujuan penyerang</p>
            <p className="break-words">{r.evil}</p>
          </div>
        </div>
      </div>

      {hijacked && gate.ideal && (
        <p className="text-xs text-danger-soft">Penjaga yang seharusnya ada: {gate.ideal.label}</p>
      )}
      <p className={`${CAPTION} fx-in`} style={{ color: gate.tone, ...stagger(4, STEP_MS) }}>
        {ROUTE_CAPTION[gate.verdict]}
      </p>
    </div>
  );
}

/* ---- Pemilih visualisasi dan panel pembungkusnya ---- */

// Jenis visualisasi: yang tertulis di payload, atau ditebak dari data yang tersedia.
function vizKindOf(payload: Payload): VizKind {
  if (payload.viz) return payload.viz;
  if (payload.file) return "filename";
  if (payload.route) return "route";
  if (payload.zone) return "zones";
  if (payload.blob) return "steps";
  return "dump";
}

const VIZ: Record<VizKind, (props: VizProps) => React.JSX.Element> = {
  zones: ZonesViz,
  dump: DumpViz,
  filename: FilenameViz,
  route: RouteViz,
  steps: StepsViz,
};

type VizPanelProps = {
  payload: Payload;
  result: Result | undefined;
  guards: Guard[];
  animKey: string;
  L: Required<Labels>;
  onReplay: () => void;
};

function VizPanel({ payload, result, guards, animKey, L, onReplay }: VizPanelProps) {
  const Viz = VIZ[vizKindOf(payload)] ?? ZonesViz; // nilai viz tak dikenal jatuh ke zona

  return (
    <VizFrame title={L.vizTitle} hint={L.vizHint} payloadId={payload.id} animKey={animKey} onReplay={onReplay}>
      {result ? (
        <Viz payload={payload} result={result} guards={guards} />
      ) : (
        <p className="text-sm text-muted">{L.missing}</p>
      )}
    </VizFrame>
  );
}

/* ---- Entry point template ---- */

export default function BoundarySimulation({ config }: { config: BoundaryConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };
  const { guards } = config;

  return (
    <SimulationShell
      config={config}
      labels={L}
      controlsTitle="Pilih implementasi, lalu lihat apa yang terjadi"
      gridClass="lg:items-stretch"
      rightClass="lg:sticky lg:top-6 lg:self-start"
      renderBelow={(c: SimCtx<BoundaryConfig>) => (
        <GuardPanel
          variant={c.variant}
          guards={guards}
          payload={c.payload}
          result={c.result}
          animKey={c.animKey}
          L={L}
        />
      )}
      renderRight={(c: SimCtx<BoundaryConfig>) => (
        <VizPanel
          payload={c.payload}
          result={c.result}
          guards={guards}
          animKey={c.animKey}
          L={L}
          onReplay={c.replay}
        />
      )}
    />
  );
}