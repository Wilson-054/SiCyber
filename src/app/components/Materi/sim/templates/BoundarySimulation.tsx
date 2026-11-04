"use client";

import SimulationShell, { type SimCtx } from "../SimulationShell";
import { useTicker } from "../hooks";
import { GREEN, RED } from "../theme";
import type { BaseResult, BasePayload, Rule, Tag, TourStep } from "../types";

/* ------------------------------------------------------------------ */
/* Template "boundary": data melintasi batas, penjaga di gerbang       */
/* menahan atau meloloskannya.                                         */
/* ------------------------------------------------------------------ */

type VizKind = "zones" | "dump" | "filename" | "route" | "steps";
// Penjaga adalah sesuatu yang bisa dipasang desain di batas.
type Guard = { id: string; label: string };
// Data yang melintasi batas: apa yang dibawa, mendarat di mana, mengubah apa.
type Zone = {
  chip: { label: string; value: string };
  field: string; // isi zona tepercaya yang bisa berubah
  before?: string;
  landed: string; // jadi apa isinya saat data lolos
  fromLabel?: string;
  toLabel?: string;
};
type FileSeg = { t: string; k: "base" | "decoy" | "real" | "junk" };
// Data yang salah alamat ketika skrip atau pemetaan yang dimuat bersifat jahat.
type Route = {
  from: string; // pengirim
  via: string; // hal yang bisa membelokkan (skrip, pemetaan subdomain)
  data: string; // yang dikirim
  app: string; // tujuan seharusnya
  evil: string; // tujuan setelah dibelokkan
  change: string; // apa yang diubah bagian jahat itu
};
// Data mentah yang diserahkan sebelum diproses, dengan satu keterangan per hasil.
type Blob = { label: string; text: string; bad?: string; good?: string };
// Skenario (kuncinya tetap `payloads` supaya seed lama tetap cocok).
type Payload = BasePayload & {
  viz?: VizKind;
  guard?: string; // penjaga yang seharusnya menahan skenario ini
  zone?: Zone;
  file?: { name: string; segs: FileSeg[] };
  route?: Route;
  blob?: Blob;
};
type Step = { title: string; text: string; tone: "bad" | "ok" | "stop" | "skip" };
type DumpRow = { user: string; stored: string; read: string };
type Result = BaseResult & {
  // Penjaga mana yang menahannya. Kosong berarti data lolos gerbang.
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
  guards: string[]; // id penjaga yang dimiliki implementasi ini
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

/* ------------------------------------------------------------------ */
/* Panel 1: penjaga di batas                                           */
/* ------------------------------------------------------------------ */

type PanelProps = {
  variant: Variant;
  guards: Guard[];
  payload: Payload;
  result: Result | undefined;
  token: string;
  run: boolean;
  L: Required<Labels>;
};

function GuardPanel({ variant, guards, payload, result, token, run, L }: PanelProps) {
  const bad = result ? result.outcome !== "neutralized" : false;
  return (
    <div className="flex h-full flex-col rounded-lg border border-[#21262D] bg-[#161B22]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
        <span className="font-medium text-[#E6EDF3]">{L.guardTitle}</span>
        <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[#F85149]">
          {payload.id.toUpperCase()}
        </span>
        <span>{L.guardHint}</span>
      </div>

      <div key={token} className="flex flex-1 flex-col justify-center gap-2 p-4">
        {guards.map((g, i) => {
          const has = variant.guards.includes(g.id);
          const stops = result?.stoppedBy === g.id;
          const missing = bad && !has && payload.guard === g.id;
          let border = "#21262D";
          let bg = "#0D1117";
          if (stops) {
            border = "#3FB95099";
            bg = "#3FB95018";
          } else if (missing) {
            border = "#F8514999";
            bg = "#F8514912";
          }
          return (
            <div
              key={g.id}
              className="flex items-start gap-3 rounded-md border px-3 py-2.5 transition-all duration-500 motion-reduce:transition-none"
              style={{
                borderColor: run ? border : "#21262D",
                backgroundColor: run ? bg : "#0D1117",
                opacity: run ? 1 : 0,
                transform: run ? "none" : "translateY(6px)",
                transitionDelay: run ? `${i * 120}ms` : "0ms",
              }}
            >
              <span
                className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-[#0D1117]"
                style={{ backgroundColor: has ? GREEN : "#484F58" }}
                aria-hidden="true"
              >
                {has ? "✓" : "–"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm" style={{ color: has ? "#E6EDF3" : "#8B949E" }}>
                  {g.label}
                </p>
                {stops && <p className="mt-0.5 text-xs text-[#3FB950]">{L.stopsThis}</p>}
                {missing && <p className="mt-0.5 text-xs text-[#FF7B72]">{L.shouldStop}</p>}
              </div>
              <span className="shrink-0 text-xs" style={{ color: has ? GREEN : "#8B949E" }}>
                {has ? L.present : L.absent}
              </span>
            </div>
          );
        })}
        <p className="pt-1 text-[11px] leading-relaxed text-[#8B949E]">{L.disclaimer}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel 2: satu animasi per skenario                                  */
/* ------------------------------------------------------------------ */

const CAPTION = "text-sm leading-relaxed";
const SMALL = "text-xs text-[#8B949E]";

/* ---- zones: data melintasi tembok, gerbang menahan atau tidak ---- */

function ZonesViz({ payload, result, guards, token, run }: PanelProps) {
  const z = payload.zone;
  const n = useTicker(token, run, 900, 3);
  if (!z || !result) {
    return <p className="text-sm text-[#8B949E]">Skenario ini tidak punya animasi zona.</p>;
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
  // Chip tetap di separuh kiri sampai tiba di gerbang, lalu mendarat di separuh
  // kanan atau kembali. Ia tidak pernah keluar dari separuhnya sendiri, jadi
  // tidak menutupi teks zona yang lain.
  const x = n === 0 ? 23 : n === 1 ? 29 : crossed ? 77 : 23;
  const gateOn = n >= 1;
  const done = n >= 3;
  const tone = bad ? "#FF7B72" : GREEN;

  let right = z.before ?? "tidak ada perubahan";
  let rightColor = "#8B949E";
  if (done && crossed) {
    right = z.landed;
    rightColor = tone;
  } else if (done) {
    right = `${z.before ?? "tidak ada perubahan"} (tetap utuh)`;
    rightColor = GREEN;
  }

  return (
    <div className="space-y-3">
      <div className="relative h-60" aria-hidden="true">
        <div className="absolute bottom-0 left-0 top-0 w-[44%] rounded-md border border-dashed border-[#F85149]/40 bg-[#F85149]/5 p-2">
          <span className="text-[10px] uppercase tracking-wide text-[#F85149]">
            {z.fromLabel ?? "Zona tidak tepercaya"}
          </span>
        </div>
        <div className="absolute bottom-0 right-0 top-0 flex w-[44%] flex-col rounded-md border border-[#3FB950]/40 bg-[#3FB950]/5 p-2">
          <span className="text-[10px] uppercase tracking-wide text-[#3FB950]">
            {z.toLabel ?? "Zona tepercaya"}
          </span>
          <div className="mt-auto">
            <p className="break-words text-[11px] text-[#8B949E]">{z.field}</p>
            <p
              className="break-words font-mono text-xs transition-colors duration-500 motion-reduce:transition-none"
              style={{ color: rightColor }}
            >
              {right}
            </p>
          </div>
        </div>

        {/* tembok dan gerbangnya */}
        <div className="absolute bottom-0 left-1/2 top-0 w-1.5 -translate-x-1/2 rounded bg-[#30363D]" />
        <div
          className="absolute left-1/2 top-[30%] h-10 w-3 -translate-x-1/2 -translate-y-1/2 rounded-sm border transition-all duration-500 motion-reduce:transition-none"
          style={{
            backgroundColor: gateOn && stopper ? GREEN : "#0D1117",
            borderColor: gateOn ? (stopper ? GREEN : RED) : "#30363D",
            borderStyle: gateOn && !stopper ? "dashed" : "solid",
          }}
        />

        {/* data yang berjalan */}
        <div
          className="absolute top-[30%] max-w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-md border px-2 py-1.5 transition-[left] duration-700 ease-in-out motion-reduce:transition-none"
          style={{
            left: `${x}%`,
            borderColor: bad ? "#F8514988" : "#3FB95088",
            backgroundColor: "#161B22",
          }}
        >
          <p className="break-words text-[10px] leading-tight text-[#8B949E]">{z.chip.label}</p>
          <p className="break-words font-mono text-xs" style={{ color: bad ? "#FF7B72" : GREEN }}>
            {z.chip.value}
          </p>
        </div>
      </div>

      <p
        className="text-xs transition-colors duration-500 motion-reduce:transition-none"
        style={{ color: gateOn ? (stopper ? GREEN : "#FF7B72") : "#8B949E" }}
      >
        Gerbang: {gateText}
      </p>
      <p
        className={`${CAPTION} transition-opacity duration-500 motion-reduce:transition-none`}
        style={{ opacity: done ? 1 : 0, color: tone }}
      >
        {stopper
          ? "Gerbang menahannya, jadi isi zona tepercaya tidak berubah."
          : bad
            ? "Kiriman dari luar menembus gerbang dan mengubah isi zona tepercaya."
            : "Kiriman sah diterima dan diproses sebagaimana mestinya."}
      </p>
    </div>
  );
}

/* ---- dump: yang dibaca penyerang dari tabel yang bocor ---- */

function DumpViz({ result, token, run }: PanelProps) {
  const dump = result?.dump;
  const rowCount = dump ? dump.rows.length : 0;
  const n = useTicker(token, run, 600, rowCount + 2);
  if (!dump) return <p className="text-sm text-[#8B949E]">Skenario ini tidak punya tabel untuk dibaca.</p>;

  const counts = new Map<string, number>();
  for (const r of dump.rows) counts.set(r.stored, (counts.get(r.stored) ?? 0) + 1);
  const revealed = n > rowCount;
  const readable = dump.mode !== "opaque";
  const color = readable ? "#FF7B72" : GREEN;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-1.5 font-mono text-xs">
        <span className={`${SMALL} font-sans`}>Pengguna</span>
        <span className={`${SMALL} font-sans`}>Tersimpan di database</span>
        <span className={`${SMALL} font-sans`}>
          {dump.mode === "decode" ? "Setelah di-decode" : "Yang dibaca penyerang"}
        </span>
        {dump.rows.map((r, i) => {
          const shown = i < n;
          const dup = (counts.get(r.stored) ?? 0) > 1 && dump.mode === "match";
          return (
            <div key={i} className="contents">
              <span
                className="py-1 text-[#C9D1D9] transition-opacity duration-500 motion-reduce:transition-none"
                style={{ opacity: shown ? 1 : 0 }}
              >
                {r.user}
              </span>
              <span
                className="min-w-0 break-all rounded border px-2 py-1 transition-all duration-500 motion-reduce:transition-none"
                style={{
                  opacity: shown ? 1 : 0,
                  transform: shown ? "none" : "translateY(6px)",
                  borderColor: dup ? "#F8514988" : "#30363D",
                  backgroundColor: dup ? "#F8514912" : "#0D1117",
                  color: "#C9D1D9",
                }}
              >
                {r.stored}
              </span>
              <span
                className="min-w-0 break-all rounded border px-2 py-1 transition-all duration-500 motion-reduce:transition-none"
                style={{
                  opacity: revealed ? 1 : 0,
                  transitionDelay: revealed ? `${i * 150}ms` : "0ms",
                  borderColor: readable ? "#F8514966" : "#3FB95066",
                  backgroundColor: readable ? "#F8514918" : "#3FB95018",
                  color,
                }}
              >
                {r.read}
              </span>
            </div>
          );
        })}
      </div>
      <p
        className={`${CAPTION} transition-opacity duration-500 motion-reduce:transition-none`}
        style={{ opacity: revealed ? 1 : 0, color }}
      >
        {dump.note}
      </p>
    </div>
  );
}

/* ---- filename: yang dilihat pengecekan, di mana file mendarat, apa yang jalan ---- */

const SEG_STYLE: Record<FileSeg["k"], string> = {
  base: "#C9D1D9",
  decoy: "#F0883E",
  real: "#FF7B72",
  junk: "#8B949E",
};
const TONE_COLOR: Record<Step["tone"], string> = {
  bad: RED,
  ok: GREEN,
  stop: GREEN,
  skip: "#484F58",
};

function StepList({ steps, n }: { steps: Step[]; n: number }) {
  return (
    <div className="border-l-2 border-[#21262D] pl-4">
      {steps.map((s, i) => {
        const shown = i < n;
        const c = TONE_COLOR[s.tone];
        return (
          <div
            key={i}
            className="relative pb-3 transition-all duration-500 last:pb-0 motion-reduce:transition-none"
            style={{ opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(6px)" }}
          >
            <span
              className="absolute -left-[1.4rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-[#161B22]"
              style={{ backgroundColor: c }}
              aria-hidden="true"
            />
            <p className="text-xs font-medium" style={{ color: s.tone === "skip" ? "#8B949E" : "#E6EDF3" }}>
              {s.title}
            </p>
            <p className="text-sm leading-relaxed" style={{ color: s.tone === "skip" ? "#8B949E" : "#C9D1D9" }}>
              {s.text}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function FilenameViz({ payload, result, token, run }: PanelProps) {
  const steps = result?.steps ?? [];
  const n = useTicker(token, run, 800, steps.length + 1);
  const file = payload.file;
  if (!file || !result) {
    return <p className="text-sm text-[#8B949E]">Skenario ini tidak punya nama file untuk dibedah.</p>;
  }
  const last = steps[steps.length - 1];
  const lastColor = result.outcome === "neutralized" ? GREEN : "#FF7B72";

  return (
    <div className="space-y-3">
      <div>
        <p className={`mb-1.5 ${SMALL}`}>Nama file dari penyerang</p>
        <div className="break-all rounded border border-[#30363D] bg-[#0D1117] px-3 py-2 font-mono text-sm">
          {file.segs.map((s, i) => (
            <span
              key={i}
              className="transition-colors duration-500 motion-reduce:transition-none"
              style={{
                color: run ? SEG_STYLE[s.k] : "#C9D1D9",
                textDecoration: s.k === "decoy" ? "underline" : "none",
                opacity: s.k === "junk" ? 0.8 : 1,
              }}
            >
              {s.t}
            </span>
          ))}
        </div>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#8B949E]">
          <span style={{ color: SEG_STYLE.decoy }}>oranye: yang dilihat pengecekan</span>
          <span style={{ color: SEG_STYLE.real }}>merah: yang akhirnya dipakai server</span>
        </p>
      </div>

      <StepList steps={steps} n={n} />

      {last && (
        <p
          className={`${CAPTION} transition-opacity duration-500 motion-reduce:transition-none`}
          style={{ opacity: n > steps.length ? 1 : 0, color: lastColor }}
        >
          {result.outcome === "neutralized"
            ? "Tidak ada kode penyerang yang berjalan di server."
            : "Berkas penyerang berjalan sebagai program di server."}
        </p>
      )}
    </div>
  );
}

/* ---- steps: urutan operasi adalah pelajarannya ---- */

function StepsViz({ payload, result, token, run }: PanelProps) {
  const steps = result?.steps ?? [];
  const n = useTicker(token, run, 800, steps.length + 1);
  if (!result || steps.length === 0) {
    return <p className="text-sm text-[#8B949E]">Skenario ini tidak punya langkah untuk diperlihatkan.</p>;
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
          <div className="break-all rounded border border-[#30363D] bg-[#0D1117] px-3 py-2 font-mono text-sm text-[#C9D1D9]">
            {blob.text}
          </div>
        </div>
      )}
      <StepList steps={steps} n={n} />
      <p
        className={`${CAPTION} transition-opacity duration-500 motion-reduce:transition-none`}
        style={{ opacity: n > steps.length ? 1 : 0, color: bad ? "#FF7B72" : GREEN }}
      >
        {caption}
      </p>
    </div>
  );
}

/* ---- route: skrip atau pemetaan jahat membelokkan data ke tempat yang salah ---- */

function RouteViz({ payload, result, guards, token, run }: PanelProps) {
  const r = payload.route;
  const n = useTicker(token, run, 900, 3);
  if (!r || !result) {
    return <p className="text-sm text-[#8B949E]">Skenario ini tidak punya rute untuk digambarkan.</p>;
  }
  const bad = result.outcome !== "neutralized";
  const stopper = guards.find((g) => g.id === result.stoppedBy);
  const ideal = guards.find((g) => g.id === payload.guard);
  const done = n >= 3;
  const tone = bad ? "#FF7B72" : GREEN;

  let viaNote = "";
  let viaColor = "#8B949E";
  if (n >= 2 && stopper) {
    viaNote = `${stopper.label}: perubahan ditolak`;
    viaColor = GREEN;
  } else if (n >= 2 && bad) {
    viaNote = r.change;
    viaColor = "#FF7B72";
  } else if (n >= 2) {
    viaNote = "tidak ada yang berubah";
    viaColor = GREEN;
  }

  // Semua ditata dalam alur normal, jadi teks panjang hanya membuat kotak lebih
  // tinggi dan tidak pernah menutupi kotak lain. "Gerakannya" adalah panah yang menyala.
  const arrow = (on: boolean, color: string) => (
    <span
      className="text-lg leading-none transition-colors duration-500 motion-reduce:transition-none"
      style={{ color: on ? color : "#30363D" }}
    >
      →
    </span>
  );

  return (
    <div className="space-y-3">
      <div
        className="rounded-md border bg-[#0D1117] px-3 py-2 transition-colors duration-500 motion-reduce:transition-none"
        style={{ borderColor: n >= 2 && bad ? "#F8514988" : "#30363D" }}
      >
        <p className="text-[10px] uppercase tracking-wide text-[#8B949E]">Data yang dikirim</p>
        <p
          className="break-words font-mono text-sm transition-colors duration-500 motion-reduce:transition-none"
          style={{ color: n >= 2 ? (bad ? "#FF7B72" : GREEN) : "#C9D1D9" }}
        >
          {r.data}
        </p>
      </div>

      <div
        className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.3fr)_auto_minmax(0,1.1fr)] items-stretch gap-x-2"
        aria-hidden="true"
      >
        <div className="self-center rounded-md border border-[#30363D] bg-[#0D1117] p-2 text-xs text-[#C9D1D9]">
          {r.from}
        </div>
        <div className="flex items-center">{arrow(n >= 1, "#C9D1D9")}</div>
        <div
          className="self-center rounded-md border bg-[#0D1117] p-2 text-xs text-[#C9D1D9] transition-colors duration-500 motion-reduce:transition-none"
          style={{ borderColor: n >= 2 ? (stopper ? GREEN : bad ? RED : GREEN) : "#30363D" }}
        >
          <p className="text-[10px] uppercase tracking-wide text-[#8B949E]">Dimuat dari luar</p>
          <p className="break-words">{r.via}</p>
          <p
            className="mt-1 break-words text-[11px] transition-opacity duration-500 motion-reduce:transition-none"
            style={{ opacity: n >= 2 ? 1 : 0, color: viaColor }}
          >
            {viaNote || " "}
          </p>
        </div>
        <div className="flex flex-col justify-around">
          {arrow(n >= 2 && !bad, GREEN)}
          {arrow(n >= 2 && bad, RED)}
        </div>
        <div className="flex flex-col gap-2">
          <div
            className="rounded-md border border-dashed p-2 text-xs text-[#C9D1D9] transition-colors duration-500 motion-reduce:transition-none"
            style={{
              borderColor: done && !bad ? GREEN : "#3FB95066",
              backgroundColor: done && !bad ? "#3FB95018" : "#3FB9500D",
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-[#3FB950]">Tujuan seharusnya</p>
            <p className="break-words">{r.app}</p>
          </div>
          <div
            className="rounded-md border border-dashed p-2 text-xs text-[#C9D1D9] transition-colors duration-500 motion-reduce:transition-none"
            style={{
              borderColor: done && bad ? RED : "#F8514966",
              backgroundColor: done && bad ? "#F8514918" : "#F851490D",
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-[#F85149]">Tujuan penyerang</p>
            <p className="break-words">{r.evil}</p>
          </div>
        </div>
      </div>

      {!stopper && ideal && bad && (
        <p className="text-xs text-[#FF7B72]">Penjaga yang seharusnya ada: {ideal.label}</p>
      )}
      <p
        className={`${CAPTION} transition-opacity duration-500 motion-reduce:transition-none`}
        style={{ opacity: done ? 1 : 0, color: tone }}
      >
        {stopper
          ? "Bagian dari luar tidak lolos pemeriksaan, jadi data tetap sampai ke tujuan yang benar."
          : bad
            ? "Bagian dari luar mengubah tujuan data, dan data sampai ke penyerang."
            : "Tidak ada yang berubah, data sampai ke tujuan yang benar."}
      </p>
    </div>
  );
}

function VizPanel(props: PanelProps & { onReplay: () => void }) {
  const { payload, result, L, onReplay } = props;
  const kind: VizKind =
    payload.viz ??
    (payload.file
      ? "filename"
      : payload.route
        ? "route"
        : payload.zone
          ? "zones"
          : payload.blob
            ? "steps"
            : "dump");

  let body;
  if (!result) {
    body = <p className="text-sm text-[#8B949E]">{L.missing}</p>;
  } else if (kind === "filename") body = <FilenameViz {...props} />;
  else if (kind === "route") body = <RouteViz {...props} />;
  else if (kind === "steps") body = <StepsViz {...props} />;
  else if (kind === "dump") body = <DumpViz {...props} />;
  else body = <ZonesViz {...props} />;

  return (
    <div className="flex h-full flex-col rounded-lg border border-[#21262D] bg-[#161B22]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#21262D] px-4 py-2.5 text-xs text-[#8B949E]">
        <span className="font-medium text-[#E6EDF3]">{L.vizTitle}</span>
        <span className="rounded bg-[#F85149]/15 px-1.5 py-0.5 font-mono text-[#F85149]">
          {payload.id.toUpperCase()}
        </span>
        <span className="flex-1">{L.vizHint}</span>
        <button
          type="button"
          onClick={onReplay}
          className="rounded border border-[#21262D] px-3 py-2 text-xs text-[#8B949E] transition-colors hover:border-[#F0883E] hover:text-[#F0883E]"
        >
          Putar ulang
        </button>
      </div>
      {/* diberi key token agar pilihan baru dipasang ulang di keadaan awal */}
      <div key={props.token} className="flex flex-1 flex-col p-4">
        {body}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Entry point template                                                */
/* ------------------------------------------------------------------ */

export default function BoundarySimulation({ config }: { config: BoundaryConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };
  const panel = (c: SimCtx<BoundaryConfig>): PanelProps => ({
    variant: c.variant,
    guards: config.guards,
    payload: c.payload,
    result: c.result,
    token: c.token,
    run: c.run,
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
