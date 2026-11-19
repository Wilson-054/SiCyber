"use client";

import type { ReactNode } from "react";
import SimulationShell, { VizFrame } from "../SimulationShell";
import { CookieIcon, LockIcon, PersonIcon, ShieldIcon } from "../icons";
import { AMBER, BLUE, GREEN, RED, SOFT_RED, alpha, stagger } from "../theme";
import type { BasePayload, BaseResult, BaseVariant, Rule, TourStep } from "../types";

/* ---------------- Tipe data (bentuk config di database) ---------------- */

type NodeState = "ok" | "fail" | "skip";
type Line = { t: string; leak?: boolean };
type Decision = {
  verdict: "allow" | "deny";
  should: "allow" | "deny";
  allowLabel?: string;
  denyLabel?: string;
  nodes: { label: string; state: NodeState; note?: string }[];
};
type Ledger = {
  rows: { label: string; before: string; after: string; bad?: boolean }[];
  note?: string;
};
type ResponseView = { status: string; lines: Line[]; learned: string[] };
type Cell = "ok" | "err" | "silent" | "crash" | "dead";
type Health = { timeline: Cell[]; alive?: boolean };
type Exposure = {
  title?: string;
  lines: Line[];
  installs?: { label: string; open: boolean }[];
  installsTitle?: string;
};
type Actor = "attacker" | "victim" | "server";
type SessionStep = {
  actor: Actor;
  text: string;
  sid?: string;
  bad?: boolean;
  blocked?: boolean;
  cookie?: boolean;
};
type SessionView = {
  steps: SessionStep[];
  attackerIn: boolean;
  vault?: string;
  held?: string;
  chipLabel?: string;
  verdictTitle?: string;
  verdictBad?: string;
  verdictGood?: string;
};
type Compare = {
  a: string;
  b: string;
  rows: { label: string; a: string; b: string }[];
  yes?: string;
  no?: string;
};
type NetTarget = "public" | "redis" | "metadata" | "admin";
type Network = {
  url: string;
  target: NetTarget;
  gate: { label: string; state: "open" | "closed" | "none"; note?: string };
  passed: boolean;
  leaked?: string[];
};

type Result = BaseResult & {
  decision?: Decision;
  ledger?: Ledger;
  response?: ResponseView;
  health?: Health;
  exposure?: Exposure;
  session?: SessionView;
  compare?: Compare;
  network?: Network;
};
type Variant = Omit<BaseVariant, "results"> & { results: Record<string, Result | undefined> };

const DEFAULT_LABELS = {
  list: "Skenario",
  listHint: "(ketuk untuk detail)",
  detail: "Latar skenario",
  allSafe: "Semua {total} skenario berakhir aman",
  someBad: "{n} dari {total} skenario berujung bahaya",
  legendBad: "berujung bahaya",
  legendGood: "aman / berjalan normal",
  missing: "Hasil untuk skenario ini belum tersedia di implementasi ini.",
  vizTitle: "Apa yang terjadi",
  vizHint: "ketuk skenario lain untuk mengganti",
  disclaimer:
    "Visualisasi ini menggambarkan konsep, bukan simulasi sistem nyata. Nama, angka, dan perilaku runtime hanyalah contoh.",
};
type Labels = Partial<typeof DEFAULT_LABELS>;

export type FaultConfig = {
  payloads: BasePayload[];
  variants: Variant[];
  tour?: TourStep[];
  rules?: Rule[];
  labels?: Labels;
};

/* ---------------- Bahan bersama ----------------
   Satu-satunya animasi: elemen muncul berurutan (.fx-in + at(i)). Tidak ada timer atau state. */

type VizProps<T> = { payload: BasePayload; result: Result; data: T };

const MUTED = "var(--color-muted)";
const LINE = "var(--color-line-strong)";
const SMALL = "text-xs text-muted";

// Kecepatan: langkah bermakna (lambat) dan baris terminal (cepat). Kotak request HealthViz menghitung sendiri.
const STEP_MS = 500;
const LINE_MS = 150;
const at = (i: number) => stagger(i, STEP_MS);
const isBad = (r: Result) => r.outcome !== "neutralized";
const tone = (bad: boolean) => (bad ? SOFT_RED : GREEN);

// Kalimat penjelasan di bawah tiap visualisasi; ms = kapan mulai muncul.
function Reason({ result, ms }: { result: Result; ms: number }) {
  return (
    <p className="fx-in text-sm leading-relaxed" style={{ color: tone(isBad(result)), animationDelay: `${ms}ms` }}>
      {result.reason}
    </p>
  );
}

// Garis waktu vertikal: dipakai DecisionViz dan SessionViz.
type TimelineItem = { color: string; marker: ReactNode; border?: string; body: ReactNode };

function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3">
      {items.map((it, i) => (
        <li key={i} className="contents">
          <div className="relative flex flex-col items-center">
            <span
              className="fx-in relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 bg-bg text-sm font-bold"
              style={{ borderColor: it.color, color: it.color, ...at(i) }}
            >
              {it.marker}
            </span>
            {i < items.length - 1 && <span className="mt-0.5 w-0.5 flex-1 bg-line" />}
          </div>
          <div
            className="fx-in mb-2 rounded-md border bg-bg px-3 py-2"
            style={{ borderColor: it.border ?? LINE, ...at(i) }}
          >
            {it.body}
          </div>
        </li>
      ))}
    </ol>
  );
}

// Jendela terminal: dipakai ResponseViz dan ExposureViz.
function Terminal({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line-strong bg-bg">
      <div className="flex items-center gap-1.5 border-b border-line bg-surface px-3 py-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-danger" />
        <span className="h-2.5 w-2.5 rounded-full bg-warn" />
        <span className="h-2.5 w-2.5 rounded-full bg-ok" />
        <span className="ml-2 min-w-0 flex-1 truncate font-mono text-[11px] text-muted">{title}</span>
      </div>
      <div className="space-y-1 p-3 font-mono text-xs">{children}</div>
    </div>
  );
}

// Baris keluaran; baris bertanda leak disorot merah.
function LeakLines({ lines, startMs = 0 }: { lines: Line[]; startMs?: number }) {
  return (
    <>
      {lines.map((l, i) => (
        <p
          key={i}
          className="fx-in whitespace-pre-wrap break-all rounded px-1"
          style={{
            color: l.leak ? SOFT_RED : "var(--color-fg-soft)",
            fontWeight: l.leak ? 700 : 400,
            backgroundColor: l.leak ? alpha(RED, 13) : "transparent",
            ...stagger(i, LINE_MS, startMs),
          }}
        >
          {l.t}
        </p>
      ))}
    </>
  );
}

/* ---------------- Visualisasi ---------------- */

const NODE: Record<NodeState, { color: string; mark: string; text: string }> = {
  ok: { color: GREEN, mark: "✓", text: "berfungsi" },
  fail: { color: RED, mark: "✕", text: "gagal" },
  skip: { color: MUTED, mark: "–", text: "dilewati" },
};

function DecisionViz({ result, data: d }: VizProps<Decision>) {
  const vc = isBad(result) ? RED : GREEN;
  const allow = d.verdict === "allow";
  const items: TimelineItem[] = d.nodes.map((n) => {
    const s = NODE[n.state] ?? NODE.skip;
    return {
      color: s.color,
      marker: s.mark,
      border: alpha(s.color, 60),
      body: (
        <>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-fg">{n.label}</span>
            <span className="text-xs" style={{ color: s.color }}>
              {s.text}
            </span>
          </div>
          {n.note && <p className="mt-0.5 break-words text-xs text-muted">{n.note}</p>}
        </>
      ),
    };
  });

  return (
    <div className="space-y-3">
      <Timeline items={items} />
      <div
        className="fx-in flex items-center gap-4 rounded-lg border bg-bg px-4 py-3"
        style={{ borderColor: vc, ...at(d.nodes.length) }}
      >
        <LockIcon open={allow} color={vc} size={40} />
        <div className="min-w-0">
          <p className={SMALL}>Keputusan sistem</p>
          <p className="font-mono text-lg font-semibold" style={{ color: vc }}>
            {allow ? (d.allowLabel ?? "ALLOW (akses diberikan)") : (d.denyLabel ?? "DENY (akses ditolak)")}
          </p>
          <p className="mt-1 text-xs text-muted">Seharusnya: {d.should === "allow" ? "ALLOW" : "DENY"}</p>
        </div>
      </div>
      <Reason result={result} ms={(d.nodes.length + 1) * STEP_MS} />
    </div>
  );
}

function LedgerViz({ result, data: l }: VizProps<Ledger>) {
  const head = `${SMALL} font-sans`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 gap-y-2 font-mono text-xs">
        <span className={head}>Data</span>
        <span className={head}>Sebelum</span>
        <span className={head}>Sesudah</span>
        {l.rows.map((r, i) => {
          const color = r.bad ? RED : r.before !== r.after ? "var(--color-fg-soft)" : GREEN;
          return (
            <div key={i} className="contents">
              <span className="fx-in py-1 font-sans text-fg-soft" style={at(i)}>
                {r.label}
              </span>
              <span
                className="fx-in min-w-0 break-words rounded border border-line-strong bg-bg px-2 py-1 text-muted"
                style={at(i)}
              >
                {r.before}
              </span>
              <span
                className="fx-in min-w-0 break-words rounded border px-2 py-1"
                style={{
                  borderColor: r.bad ? alpha(RED, 53) : LINE,
                  backgroundColor: r.bad ? alpha(RED, 9) : "var(--color-bg)",
                  color,
                  ...at(i),
                }}
              >
                {r.after}
              </span>
            </div>
          );
        })}
      </div>
      {l.note && (
        <p className="fx-in text-sm leading-relaxed text-muted" style={at(l.rows.length)}>
          {l.note}
        </p>
      )}
      <Reason result={result} ms={(l.rows.length + 1) * STEP_MS} />
    </div>
  );
}

function ResponseViz({ payload, result, data: r }: VizProps<ResponseView>) {
  const bad = isBad(result);
  const leaks = r.lines.filter((l) => l.leak).length;
  const learnedMs = (r.lines.length + 1) * LINE_MS;
  const CHIP = 300;

  return (
    <div className="space-y-3">
      <Terminal title="penyerang@kali: ~">
        <p className="break-all text-fg">
          <span className="text-ok">$ </span>
          {payload.raw}
        </p>
        <p className="fx-in" style={{ color: tone(bad), ...at(0) }}>
          {r.status}
        </p>
        <LeakLines lines={r.lines} startMs={LINE_MS} />
      </Terminal>
      <p className="text-[11px] text-muted">
        <span style={{ color: SOFT_RED }}>merah</span>: informasi yang seharusnya tidak sampai ke pengguna
        {leaks === 0 ? " (tidak ada pada respons ini)" : ""}
      </p>

      <div className="rounded-lg border border-dashed border-line-strong bg-surface p-3">
        <p className="mb-2 flex items-center gap-2 text-xs font-medium text-fg-soft">
          <PersonIcon color={SOFT_RED} kind="attacker" size={20} />
          Catatan penyerang
        </p>
        {r.learned.length === 0 ? (
          <p className="fx-in flex items-center gap-2 text-sm text-ok" style={{ animationDelay: `${learnedMs}ms` }}>
            <ShieldIcon color={GREEN} />
            Tidak ada informasi baru.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {r.learned.map((x, i) => (
              <span
                key={i}
                className="fx-in rounded border border-danger/60 bg-danger/15 px-2 py-1 text-xs font-medium text-danger-soft"
                style={stagger(i, CHIP, learnedMs)}
              >
                {x}
              </span>
            ))}
          </div>
        )}
      </div>
      <Reason result={result} ms={learnedMs + Math.max(r.learned.length, 1) * CHIP} />
    </div>
  );
}

const CELL: Record<Cell, { color: string; label: string; mark: string }> = {
  ok: { color: GREEN, label: "berhasil", mark: "✓" },
  err: { color: BLUE, label: "error ditangani", mark: "!" },
  silent: { color: AMBER, label: "sukses semu", mark: "?" },
  crash: { color: RED, label: "proses crash", mark: "✕" },
  dead: { color: LINE, label: "tidak dilayani", mark: "–" },
};

// Kartu status server. Dua kartu ditumpuk di sel grid yang sama: kartu "HIDUP" di bawah, kartu akhir
// (MATI / macet) di atas. Kartu atas muncul seketika (durasi 1 ms, bukan fade) dan latarnya buram penuh,
// jadi teks "HIDUP" dan "MATI" tidak pernah terlihat bersamaan. Tanpa state.
function StatusCard({
  color,
  border,
  text,
  textColor,
  delayMs,
  hidden,
}: {
  color: string;
  border: string;
  text: string;
  textColor?: string;
  delayMs?: number;
  hidden?: boolean;
}) {
  const late = delayMs !== undefined;
  return (
    <div
      aria-hidden={hidden || undefined}
      className={`col-start-1 row-start-1 flex items-center gap-3 rounded-lg border bg-bg p-3 ${late ? "fx-in" : ""}`}
      style={
        late
          ? { borderColor: border, animationDelay: `${delayMs}ms`, animationDuration: "1ms" }
          : { borderColor: border }
      }
    >
      <div className="relative">
        <PersonIcon color={color} kind="server" size={40} />
        <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full" style={{ backgroundColor: color }} />
      </div>
      <div className="min-w-0 flex-1">
        <p className={SMALL}>Status proses server</p>
        <p className="text-sm font-medium" style={{ color: textColor ?? color }}>
          {text}
        </p>
      </div>
    </div>
  );
}

function HealthViz({ result, data: h }: VizProps<Health>) {
  const n = h.timeline.length;
  // Total sekitar 5 detik berapa pun jumlah request, dengan batas 450 ms per kotak.
  const stepMs = Math.min(450, Math.round(5000 / Math.max(n, 1)));
  const crashIdx = h.timeline.indexOf("crash");
  const deadIdx = h.timeline.indexOf("dead");
  const crashed = crashIdx >= 0;
  const stalled = !crashed && deadIdx >= 0;
  // Status berganti sedikit setelah kotak penyebabnya mulai muncul, bukan bersamaan.
  const switchMs = (crashed ? crashIdx : deadIdx) * stepMs + 250;
  const used = Array.from(new Set(h.timeline));

  return (
    <div className="space-y-3">
      <div className="grid">
        <StatusCard color={GREEN} border={LINE} text="HIDUP" hidden={crashed || stalled} />
        {crashed && (
          <StatusCard
            color={RED}
            border={RED}
            textColor={SOFT_RED}
            text="MATI. Semua request berikutnya gagal, termasuk dari pengguna sah."
            delayMs={switchMs}
          />
        )}
        {stalled && (
          <StatusCard
            color={AMBER}
            border={AMBER}
            text="HIDUP, tetapi tidak melayani request. Sumber daya habis, pengguna sah ikut tertahan."
            delayMs={switchMs}
          />
        )}
      </div>

      <div>
        <p className={`mb-1.5 ${SMALL}`}>Request ke server (kiri ke kanan)</p>
        <div className="flex flex-wrap gap-1.5" role="img" aria-label="Aliran request dan hasil tiap request">
          {h.timeline.map((c, i) => {
            const s = CELL[c] ?? CELL.dead;
            return (
              <span
                key={i}
                title={s.label}
                className={`relative h-7 w-7 rounded bg-line ${c === "crash" ? "scale-110" : ""}`}
              >
                <span
                  className="fx-in absolute inset-0 flex items-center justify-center rounded text-[11px] font-bold text-bg"
                  style={{ backgroundColor: s.color, ...stagger(i, stepMs) }}
                >
                  {s.mark}
                </span>
              </span>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
          {used.map((c) => (
            <span key={c} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: (CELL[c] ?? CELL.dead).color }} />
              {(CELL[c] ?? CELL.dead).label}
            </span>
          ))}
        </div>
      </div>

      <p
        className="fx-in text-sm leading-relaxed"
        style={{ color: tone(isBad(result)), ...stagger(n, stepMs) }}
      >
        {result.reason}
        {h.timeline.includes("silent") ? " Kotak kuning: request tampak sukses padahal datanya salah." : ""}
      </p>
    </div>
  );
}

function ExposureViz({ result, data: e }: VizProps<Exposure>) {
  const installs = e.installs ?? [];
  const openTotal = installs.filter((x) => x.open).length;
  const afterMs = e.lines.length * LINE_MS;
  const CHIP = 300;

  return (
    <div className="space-y-3">
      <Terminal title={e.title ?? "terminal"}>
        <LeakLines lines={e.lines} />
      </Terminal>

      {installs.length > 0 && (
        <div>
          <p className={`mb-1.5 flex items-center justify-between ${SMALL}`}>
            <span>{e.installsTitle ?? "Instalasi di organisasi lain"}</span>
            <span className="font-mono" style={{ color: openTotal > 0 ? SOFT_RED : GREEN }}>
              {openTotal} dari {installs.length} terbuka
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {installs.map((ins, i) => {
              const c = ins.open ? RED : GREEN;
              return (
                <div
                  key={i}
                  className="fx-in flex items-center gap-2 rounded-md border px-2 py-2 text-xs"
                  style={{ borderColor: c, backgroundColor: alpha(c, 12), ...stagger(i, CHIP, afterMs) }}
                >
                  <LockIcon open={ins.open} color={c} size={20} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-fg">{ins.label}</p>
                    <p style={{ color: ins.open ? SOFT_RED : GREEN }}>{ins.open ? "terbuka" : "tetap aman"}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <Reason result={result} ms={afterMs + Math.max(installs.length, 1) * CHIP} />
    </div>
  );
}

const ACTOR: Record<Actor, { label: string; color: string }> = {
  attacker: { label: "Penyerang", color: SOFT_RED },
  victim: { label: "Korban", color: BLUE },
  server: { label: "Server", color: MUTED },
};

function SessionViz({ result, data: v }: VizProps<SessionView>) {
  const vc = v.attackerIn ? RED : GREEN;
  const chipLabel = v.chipLabel ?? "sid";
  const held = v.held ?? [...v.steps].reverse().find((s) => s.actor === "attacker" && s.sid)?.sid ?? "-";
  const ns = v.steps.length;

  const items: TimelineItem[] = v.steps.map((st) => {
    const a = ACTOR[st.actor];
    const color = st.bad ? RED : a.color;
    return {
      color,
      marker: <PersonIcon color={color} kind={st.actor} size={18} />,
      border: st.bad ? alpha(RED, 60) : LINE,
      body: (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded px-1.5 py-0.5 text-[11px] font-medium"
              style={{ color: a.color, backgroundColor: alpha(a.color, 13) }}
            >
              {a.label}
            </span>
            <span className="min-w-0 flex-1 text-sm text-fg">{st.text}</span>
            {st.blocked && (
              <span className="flex items-center gap-1 rounded border border-ok/60 bg-ok/15 px-1.5 py-0.5 text-[11px] font-medium text-ok">
                <ShieldIcon color={GREEN} size={13} />
                diblokir
              </span>
            )}
            {st.cookie && <CookieIcon color={AMBER} size={18} />}
          </div>
          {st.sid && (
            <p
              className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[11px]"
              style={{
                color: st.bad ? SOFT_RED : MUTED,
                borderColor: st.bad ? alpha(RED, 53) : LINE,
                backgroundColor: st.bad ? alpha(RED, 8) : "var(--color-surface)",
              }}
            >
              <CookieIcon color={st.bad ? RED : MUTED} size={14} />
              <span className="min-w-0 break-all">
                {chipLabel} = {st.sid}
              </span>
            </p>
          )}
        </>
      ),
    };
  });

  return (
    <div className="space-y-3">
      <Timeline items={items} />

      <div className="fx-in rounded-lg border bg-bg p-3" style={{ borderColor: vc, ...at(ns) }}>
        <p className={`mb-2 ${SMALL}`}>{v.verdictTitle ?? "ID sesi yang dipegang penyerang"}</p>
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-col items-center gap-1">
            <PersonIcon color={SOFT_RED} kind="attacker" size={34} />
            <span
              className="max-w-[7.5rem] truncate rounded-full border border-danger/50 bg-danger/10 px-2 py-0.5 font-mono text-[10px] text-danger-soft"
              title={held}
            >
              {held}
            </span>
          </div>
          <span aria-hidden="true" className="flex-1 text-center text-2xl font-bold" style={{ color: vc }}>
            {v.attackerIn ? "→" : "✕"}
          </span>
          <div className="flex min-w-0 flex-col items-center gap-1">
            <span
              className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border-2"
              style={{ borderColor: vc, backgroundColor: alpha(vc, 13) }}
            >
              <LockIcon open={v.attackerIn} color={vc} size={22} />
            </span>
            <span className="text-[10px] text-muted">{v.vault ?? "Akun korban"}</span>
          </div>
        </div>
        <p className="mt-2 text-sm font-medium" style={{ color: vc }}>
          {v.attackerIn
            ? (v.verdictBad ?? "Terautentikasi sebagai korban")
            : (v.verdictGood ?? "Tidak berguna (tidak terautentikasi)")}
        </p>
      </div>
      <Reason result={result} ms={(ns + 1) * STEP_MS} />
    </div>
  );
}

function CompareViz({ result, data: c }: VizProps<Compare>) {
  const distinguishable = c.rows.some((r) => r.a !== r.b);
  const vc = isBad(result) ? RED : GREEN;
  const stamp = distinguishable ? (c.yes ?? "BISA DIBEDAKAN") : (c.no ?? "TIDAK BISA DIBEDAKAN");
  const head = (name: string, icon: ReactNode) => (
    <div className="rounded-lg border border-line-strong bg-bg px-2 py-2 text-center">
      <div className="flex justify-center">{icon}</div>
      <p className="mt-1 break-words font-medium text-fg">{name}</p>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,.8fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-2 text-xs">
        <span />
        {head(c.a, <PersonIcon color={BLUE} kind="victim" size={26} />)}
        {head(c.b, <PersonIcon color={MUTED} kind="ghost" size={26} />)}

        {c.rows.map((r, i) => {
          const differs = r.a !== r.b;
          const col = differs ? RED : GREEN;
          const cell = (txt: string) => (
            <div
              className="fx-in min-w-0 break-words rounded-md border px-2 py-1.5 font-mono"
              style={{
                borderColor: alpha(col, 60),
                backgroundColor: alpha(col, 8),
                color: differs ? SOFT_RED : "var(--color-fg-soft)",
                ...at(i),
              }}
            >
              {txt}
            </div>
          );
          return (
            <div key={i} className="contents">
              <div className="fx-in flex items-center justify-between gap-1 text-fg-soft" style={at(i)}>
                <span className="min-w-0 break-words">{r.label}</span>
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-bg"
                  style={{ backgroundColor: col }}
                >
                  {differs ? "≠" : "="}
                </span>
              </div>
              {cell(r.a)}
              {cell(r.b)}
            </div>
          );
        })}
      </div>

      <div
        className="fx-in flex items-center justify-center rounded-lg border-2 border-dashed px-3 py-4"
        style={{ borderColor: vc, backgroundColor: alpha(vc, 6), ...at(c.rows.length) }}
      >
        <p
          className="rounded border-2 px-3 py-1 text-center font-mono text-sm font-bold tracking-wide"
          style={{ color: vc, borderColor: vc }}
        >
          {stamp}
        </p>
      </div>
      <Reason result={result} ms={(c.rows.length + 1) * STEP_MS} />
    </div>
  );
}

const NET: Record<NetTarget, { x: number; y: number; name: string; sub: string }> = {
  public: { x: 318, y: 36, name: "Internet publik", sub: "situs gambar" },
  redis: { x: 318, y: 124, name: "Redis", sub: "localhost" },
  metadata: { x: 318, y: 160, name: "Metadata", sub: "169.254.169.254" },
  admin: { x: 318, y: 196, name: "Panel admin", sub: "internal-admin.local" },
};

// Ujung panah kecil yang menghadap kanan di titik (x, y); angle memutarnya mengikuti arah garis.
function Arrow({ x, y, color, angle = 0 }: { x: number; y: number; color: string; angle?: number }) {
  return (
    <path
      d={`M${x - 6} ${y - 4}L${x} ${y}L${x - 6} ${y + 4}`}
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      transform={`rotate(${angle} ${x} ${y})`}
    />
  );
}

// Peta mengalir ke kanan: penyerang, server aplikasi, gerbang, lalu tujuan. Tiap bagian muncul berurutan
// (fade saja, tanpa paket bergerak). Gerbang menyatakan DITERUSKAN atau DITAHAN dengan kata dan tanda.
function NetworkViz({ result, data: w }: VizProps<Network>) {
  const tgt = NET[w.target];
  const internal = w.target !== "public";
  const hit = w.passed && internal;
  const gateColor = w.gate.state === "closed" ? GREEN : w.gate.state === "none" ? MUTED : AMBER;
  const verdictColor = hit ? RED : !w.passed && !internal ? AMBER : GREEN;
  const leaked = w.leaked ?? [];
  const tx = tgt.x - 52; // sisi kiri kotak tujuan
  const angle = (Math.atan2(tgt.y - 112, tx - 220) * 180) / Math.PI;
  const lineColor = hit ? RED : GREEN;
  const soft = "var(--color-fg-soft)";
  const bg = "var(--color-bg)";
  const surface = "var(--color-surface)";

  return (
    <div className="space-y-3">
      <div className="fx-in rounded-md border border-line-strong bg-bg px-3 py-2" style={at(0)}>
        <p className={SMALL}>URL yang dikirim pengguna</p>
        <p className="break-all font-mono text-xs text-fg">{w.url}</p>
        <p className="mt-1 text-xs" style={{ color: hit ? SOFT_RED : soft }}>
          Tujuan: {tgt.name} ({tgt.sub}),{" "}
          {w.passed ? "tercapai" : "tidak tercapai (ditahan di gerbang)"}
        </p>
        {w.gate.note && (
          <p className="mt-1 text-xs" style={{ color: gateColor }}>
            {w.gate.label}: {w.gate.note}
          </p>
        )}
      </div>

      <div className="rounded-lg border border-line-strong bg-bg p-2">
        <svg
          viewBox="0 0 400 236"
          className="w-full"
          role="img"
          aria-label="Peta jaringan: penyerang, server aplikasi, gerbang validasi, internet publik, dan jaringan internal"
        >
          {/* 1. penyerang */}
          <g className="fx-in" style={at(1)}>
            <g transform="translate(15,95)">
              <PersonIcon color={SOFT_RED} kind="attacker" size={34} />
            </g>
            <text x="32" y="142" textAnchor="middle" fontSize="10" style={{ fill: soft }}>
              Penyerang
            </text>
          </g>

          {/* 2. server aplikasi */}
          <g className="fx-in" style={at(2)}>
            <line x1="52" y1="112" x2="102" y2="112" stroke={MUTED} strokeWidth="2" />
            <Arrow x={104} y={112} color={MUTED} />
            <rect x="104" y="86" width="56" height="52" rx="8" style={{ fill: surface }} stroke={BLUE} strokeWidth="2" />
            <g transform="translate(114,94)">
              <PersonIcon color={BLUE} kind="server" size={36} />
            </g>
            <text x="132" y="152" textAnchor="middle" fontSize="10" style={{ fill: soft }}>
              Server aplikasi
            </text>
          </g>

          {/* 3. gerbang validasi */}
          <g className="fx-in" style={at(3)}>
            <line x1="160" y1="112" x2="206" y2="112" stroke={MUTED} strokeWidth="2" />
            <Arrow x={208} y={112} color={MUTED} />
            <line
              x1="214"
              y1="86"
              x2="214"
              y2="138"
              stroke={gateColor}
              strokeWidth={w.gate.state === "none" ? 2 : 5}
              strokeDasharray={w.gate.state === "none" ? "3 5" : undefined}
              strokeLinecap="round"
              opacity={w.gate.state === "open" ? 0.45 : 1}
            />
            <text x="214" y="76" textAnchor="middle" fontSize="9" fontWeight="700" fill={gateColor}>
              {w.gate.label}
            </text>
          </g>

          {/* 4. keputusan gerbang */}
          <g className="fx-in" style={at(4)}>
            <text x="214" y="156" textAnchor="middle" fontSize="9" fontWeight="700" fill={verdictColor}>
              {w.passed ? "DITERUSKAN" : "DITAHAN"}
            </text>
            {!w.passed && (
              <g>
                <circle cx="214" cy="112" r="11" style={{ fill: bg }} stroke={verdictColor} strokeWidth="2.5" />
                <path d="M209 107l10 10M219 107l-10 10" stroke={verdictColor} strokeWidth="2.5" strokeLinecap="round" />
              </g>
            )}
          </g>

          {/* 5. jaringan internal dan tujuan */}
          <g className="fx-in" style={at(5)}>
            <rect
              x="252"
              y="82"
              width="140"
              height="146"
              rx="10"
              style={{ fill: hit ? alpha(RED, 7) : surface }}
              stroke={hit ? RED : LINE}
              strokeWidth="1.5"
              strokeDasharray="6 5"
            />
            <text x="322" y="96" textAnchor="middle" fontSize="9" style={{ fill: MUTED }}>
              Jaringan internal
            </text>
            {w.passed && (
              <>
                <line x1="220" y1="112" x2={tx - 2} y2={tgt.y} stroke={lineColor} strokeWidth="2.5" />
                <Arrow x={tx - 2} y={tgt.y} color={lineColor} angle={angle} />
              </>
            )}
            {(Object.keys(NET) as NetTarget[]).map((k) => {
              const t = NET[k];
              const isT = k === w.target;
              const lit = isT && w.passed;
              const ghost = isT && !w.passed;
              const c = lit ? (internal ? RED : GREEN) : MUTED;
              return (
                <g key={k} opacity={isT ? 1 : 0.5}>
                  <rect
                    x={t.x - 52}
                    y={t.y - 13}
                    width="104"
                    height="26"
                    rx="6"
                    style={{ fill: lit ? alpha(c, 13) : surface }}
                    stroke={c}
                    strokeWidth={lit ? 2.2 : 1.4}
                    strokeDasharray={ghost ? "4 3" : undefined}
                  />
                  <text x={t.x - 46} y={t.y - 1} fontSize="10" fontWeight="700" style={{ fill: lit ? c : soft }}>
                    {t.name}
                  </text>
                  <text x={t.x - 46} y={t.y + 9} fontSize="8" style={{ fill: MUTED }}>
                    {t.sub}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {leaked.map((ln, i) => (
        <p
          key={i}
          className="fx-in rounded border border-danger/60 bg-danger/12 px-2 py-1 font-mono text-xs text-danger-soft"
          style={at(6 + i)}
        >
          {ln}
        </p>
      ))}
      <Reason result={result} ms={(6 + leaked.length) * STEP_MS} />
    </div>
  );
}

// Memilih visualisasi menurut key yang ada pada result (tiap result hanya memuat satu).
function VizBody({ payload, result }: { payload: BasePayload; result: Result }) {
  const base = { payload, result };
  if (result.decision) return <DecisionViz {...base} data={result.decision} />;
  if (result.ledger) return <LedgerViz {...base} data={result.ledger} />;
  if (result.response) return <ResponseViz {...base} data={result.response} />;
  if (result.health) return <HealthViz {...base} data={result.health} />;
  if (result.exposure) return <ExposureViz {...base} data={result.exposure} />;
  if (result.session) return <SessionViz {...base} data={result.session} />;
  if (result.compare) return <CompareViz {...base} data={result.compare} />;
  if (result.network) return <NetworkViz {...base} data={result.network} />;
  return <p className="text-sm text-fg-soft">{result.reason}</p>;
}

export default function FaultSimulation({ config }: { config: FaultConfig }) {
  const L: Required<Labels> = { ...DEFAULT_LABELS, ...(config.labels ?? {}) };

  return (
    <SimulationShell
      config={config}
      labels={L}
      controlsTitle="Pilih implementasi, lalu lihat apa yang terjadi saat ada yang gagal"
      gridClass="lg:items-start"
      rightClass="lg:sticky lg:top-6 lg:self-start"
      renderRight={(c) =>
        c.result ? (
          <VizFrame
            title={L.vizTitle}
            hint={L.vizHint}
            payloadId={c.payload.id}
            animKey={c.animKey}
            onReplay={c.replay}
          >
            <VizBody payload={c.payload} result={c.result} />
            <p className="mt-4 text-[11px] leading-relaxed text-muted">{L.disclaimer}</p>
          </VizFrame>
        ) : (
          <div className="rounded-lg border border-line bg-surface p-4 text-sm text-muted">{L.missing}</div>
        )
      }
    />
  );
}