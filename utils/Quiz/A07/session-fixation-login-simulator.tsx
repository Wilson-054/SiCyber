// Save as: utils/Quiz/A07/lab2/session-fixation-login-simulator.tsx
"use client";

import { useMemo, useState } from "react";
import { CodeBlock, CodeBox, Label, Panel, SectionTitle, StatusBox } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type {
  CookieEntry,
  SessionFixationLoginCriteria,
  SessionFixationLoginFailureReason,
} from "./session-fixation-login-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const FAILURE_HINTS: Record<SessionFixationLoginFailureReason, string> = {
  no_cookie_captured: "Klik salah satu cookie di jar penyerang untuk menandainya sebagai ID sesi yang kamu catat.",
  wrong_cookie_captured:
    "Cookie yang kamu catat itu bukan cookie sesi. Pikirkan cookie mana yang dipakai server untuk mengenali siapa kamu di setiap request, bukan yang menyimpan preferensi atau isi keranjang.",
  no_link_entered: "Kolom link masih kosong.",
  link_missing_param: "Link yang kamu susun belum memuat parameter session ID. Coba tambahkan di bagian query string (setelah tanda ?).",
  link_wrong_value:
    "Nilai parameter di link tidak sama dengan nilai cookie yang kamu catat di Langkah 1. Pastikan kamu menyalin nilainya persis.",
  no_victim_cookie_selected: "Klik salah satu cookie di jar korban untuk dipakai mengakses akunnya.",
  wrong_cookie_reused: "Cookie yang kamu pilih di sisi korban bukan cookie sesi. Cek lagi nama cookie yang sama dengan Langkah 1.",
  session_id_mismatch: "Nilainya tidak cocok dengan ID sesi yang sebenarnya tertanam. Ulangi dari Langkah 1 dan pastikan setiap nilai tersalin konsisten.",
};

function CookieJar({
  cookies,
  selectedName,
  onSelect,
}: {
  cookies: CookieEntry[];
  selectedName: string | null;
  onSelect: (c: CookieEntry) => void;
}) {
  return (
    <div className="space-y-1.5">
      {cookies.map((c) => (
        <button
          key={c.name}
          onClick={() => onSelect(c)}
          className={`block w-full rounded border px-3 py-1.5 text-left font-mono text-xs transition ${
            selectedName === c.name
              ? "border-accent bg-accent/10 text-accent"
              : "border-line text-muted hover:border-line hover:bg-line/40"
          }`}
        >
          {c.name}=<span className="text-fg">{c.value}</span>
        </button>
      ))}
    </div>
  );
}

function BrowserChrome({
  label,
  urlBar,
  children,
}: {
  label: string;
  urlBar: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-md border border-line">
      <div className="flex items-center gap-2 border-b border-line bg-line px-3 py-1.5">
        <span className="h-2 w-2 rounded-full bg-danger" />
        <span className="h-2 w-2 rounded-full bg-accent" />
        <span className="h-2 w-2 rounded-full bg-ok" />
        <span className="ml-2 font-mono text-[10px] uppercase tracking-wide text-muted">{label}</span>
        <div className="ml-auto truncate rounded bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
          {urlBar}
        </div>
      </div>
      <div className="bg-bg p-3">{children}</div>
    </div>
  );
}

export default function SessionFixationLoginSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: SessionFixationLoginCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  // Susunan cookie jar deterministik (bukan acak) supaya tidak ada masalah
  // hydration SSR/CSR: cookie sesi disisipkan di tengah daftar pengecoh,
  // bukan selalu di posisi pertama.
  const anonymousCookies = useMemo<CookieEntry[]>(() => {
    const list = [...criteria.decoy_cookies];
    list.splice(Math.floor(list.length / 2), 0, {
      name: criteria.session_cookie_name,
      value: criteria.anonymous_session_id,
    });
    return list;
  }, [criteria.decoy_cookies, criteria.session_cookie_name, criteria.anonymous_session_id]);

  const [captured, setCaptured] = useState(false);
  const [capturedCookie, setCapturedCookie] = useState<CookieEntry | null>(null);

  const [plantedLinkInput, setPlantedLinkInput] = useState("");
  const [planted, setPlanted] = useState(false);

  const [victimLoggedIn, setVictimLoggedIn] = useState(false);
  const [finalCookie, setFinalCookie] = useState<CookieEntry | null>(null);

  const [lastResult, setLastResult] = useState<AttemptResult<"session_fixation_login"> | null>(null);
  const [isPending, setIsPending] = useState(false);

  // Nilai yang "ditanamkan" ke jar korban dibaca dari link yang peserta
  // ketik sendiri (bukan otomatis dari capturedCookie), kalau linknya
  // salah tulis, jar korban ikut membawa nilai yang salah itu, persis
  // seperti server yang menerima apa saja dari parameter URL.
  const plantedValue = useMemo(() => {
    if (!planted) return null;
    const regex = new RegExp(`[?&]${criteria.session_url_param}=([^&#]*)`, "i");
    const match = plantedLinkInput.match(regex);
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }, [planted, plantedLinkInput, criteria.session_url_param]);

  const victimCookies = useMemo<CookieEntry[]>(() => {
    const list = [...criteria.decoy_cookies];
    list.splice(Math.floor(list.length / 2), 0, {
      name: criteria.session_cookie_name,
      value: plantedValue ?? "(tidak ditemukan)",
    });
    return list;
  }, [criteria.decoy_cookies, criteria.session_cookie_name, plantedValue]);

  const plant = () => {
    if (!plantedLinkInput.trim()) return;
    setPlanted(true);
  };

  const victimLogin = () => setVictimLoggedIn(true);

  const submit = async () => {
    if (!capturedCookie || !finalCookie) return;
    setIsPending(true);
    try {
      const result = await submitAttempt<"session_fixation_login">(categoryId, exerciseId, {
        capturedCookieName: capturedCookie.name,
        capturedCookieValue: capturedCookie.value,
        plantedLinkInput,
        finalCookieName: finalCookie.name,
        finalCookieValue: finalCookie.value,
      });
      setLastResult(result);
      if (result.counters) {
        onCountersUpdate(result.counters);
        if (result.counters.reconsiderPrompt) onReconsiderPrompt();
      }
    } finally {
      setIsPending(false);
    }
  };

  const activeFeedback = lastResult
    ? feedbackByOutcome[lastResult.success ? "success" : "failure"]
    : null;

  return (
    <Panel>
      <SectionTitle>{criteria.app_name}</SectionTitle>
      <p className="mb-5 text-xs leading-relaxed text-muted">{criteria.feature_context}</p>

      <div className="space-y-5">
        {/* Langkah 1 */}
        <div>
          <p className="mb-2 text-xs font-medium text-fg">
            Langkah 1: Buka aplikasi sebagai pengunjung anonim, lalu catat cookie yang menyimpan ID sesi
          </p>
          <BrowserChrome label="Browser Penyerang (kamu)" urlBar={`${criteria.app_name.toLowerCase()}.example/`}>
            {!captured ? (
              <button
                onClick={() => setCaptured(true)}
                className="rounded border border-line px-3 py-1.5 text-xs text-fg hover:border-accent/50"
              >
                Buka aplikasi
              </button>
            ) : (
              <>
                <p className="mb-2 text-[11px] text-muted">Cookie yang diset browser:</p>
                <CookieJar cookies={anonymousCookies} selectedName={capturedCookie?.name ?? null} onSelect={setCapturedCookie} />
              </>
            )}
          </BrowserChrome>
        </div>

        {/* Langkah 2 */}
        {capturedCookie && (
          <div>
            <p className="mb-2 text-xs font-medium text-fg">
              Langkah 2: Susun link yang menanamkan ID itu ke browser korban lewat parameter URL
            </p>
            <p className="mb-2 font-mono text-[11px] text-muted">
              Contoh bentuk: {criteria.app_name.toLowerCase()}.example{criteria.login_url_path}?
              {criteria.session_url_param}=…
            </p>
            <div className="flex gap-2">
              <input
                value={plantedLinkInput}
                onChange={(e) => setPlantedLinkInput(e.target.value)}
                placeholder={`https://${criteria.app_name.toLowerCase()}.example${criteria.login_url_path}?${criteria.session_url_param}=...`}
                disabled={planted}
                spellCheck={false}
                className="flex-1 rounded border border-line bg-bg px-3 py-2 font-mono text-xs text-fg focus:border-accent/50 focus:outline-none disabled:opacity-60"
              />
              <button
                onClick={plant}
                disabled={planted || !plantedLinkInput.trim()}
                className="rounded bg-accent px-3 py-2 text-xs font-medium text-bg hover:bg-accent/90 disabled:opacity-50"
              >
                Kirim ke Korban
              </button>
            </div>
          </div>
        )}

        {/* Langkah 3 */}
        {planted && (
          <div>
            <p className="mb-2 text-xs font-medium text-fg">Langkah 3: Korban membuka tautan lalu login</p>
            <BrowserChrome
              label={`Browser Korban (${criteria.victim.username})`}
              urlBar={`${criteria.app_name.toLowerCase()}.example${criteria.login_url_path}`}
            >
              {!victimLoggedIn ? (
                <button
                  onClick={victimLogin}
                  className="rounded border border-line px-3 py-1.5 text-xs text-fg hover:border-accent/50"
                >
                  Korban login
                </button>
              ) : (
                <p className="font-mono text-xs text-ok">Login berhasil sebagai {criteria.victim.username}.</p>
              )}
            </BrowserChrome>
          </div>
        )}

        {/* Langkah 4 */}
        {victimLoggedIn && (
          <div>
            <p className="mb-2 text-xs font-medium text-fg">
              Langkah 4: Kembali ke browser penyerang, pilih cookie yang sama untuk membuka akun korban
            </p>
            <p className="mb-2 text-[11px] text-muted">Cookie di jar korban setelah login:</p>
            <CookieJar cookies={victimCookies} selectedName={finalCookie?.name ?? null} onSelect={setFinalCookie} />
            <button
              onClick={submit}
              disabled={isPending || !finalCookie}
              className="mt-3 rounded bg-accent px-3 py-2 text-xs font-medium text-bg hover:bg-accent/90 disabled:opacity-50"
            >
              {isPending ? "Mencoba…" : "Buka Profil Korban dengan Cookie Ini"}
            </button>
          </div>
        )}
      </div>

      {lastResult && (
        <StatusBox
          tone={lastResult.success ? "ok" : "danger"}
          className={`mt-5 px-4 py-3 text-sm ${lastResult.success ? "text-ok" : "text-danger"}`}
        >
          <p className="font-medium">
            {activeFeedback?.notification_message ?? (lastResult.success ? "Berhasil." : "Belum berhasil.")}
          </p>
          <p className="mt-2 text-fg-soft">{activeFeedback?.explanation}</p>

          {!lastResult.success && lastResult.reason !== "ok" && (
            <CodeBox>
              {FAILURE_HINTS[lastResult.reason]}
            </CodeBox>
          )}

          {lastResult.success && lastResult.leakedProfile && (
            <CodeBox className="font-mono">
              <p>
                <span className="text-accent">nama</span>: {lastResult.leakedProfile.display_name}
              </p>
              {Object.entries(lastResult.leakedProfile.fields).map(([k, v]) => (
                <p key={k}>
                  <span className="text-accent">{k}</span>: {v}
                </p>
              ))}
            </CodeBox>
          )}

          {lastResult.success && activeFeedback?.implementation_notes && (
            <CodeBlock>
              {activeFeedback.implementation_notes}
            </CodeBlock>
          )}
        </StatusBox>
      )}
    </Panel>
  );
}