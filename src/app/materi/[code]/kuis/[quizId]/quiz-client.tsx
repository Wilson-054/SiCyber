"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import MultipleChoiceQuiz from "@/../utils/Quiz/multiple-choice-quiz";
import { MAX_TAB_SWITCHES, type AttemptStatus } from "@/../utils/Quiz/quiz";
import type { AnswerMap } from "@/../utils/Quiz/types";
import {
  recordTabSwitch,
  saveDraftAnswers,
  startQuiz,
  submitQuiz,
  type QuizQuestionDTO,
  type StartQuizResult,
  type SubmitQuizResult,
  type SubmitQuizSuccess,
} from "./actions";
import NextCategoryPrompt from "./../../../../components/Materi/NextCategoryPrompt";
import ItemNav from "@/app/components/Materi/ItemNav";
import ReconsiderPrompt from "@/../utils/Quiz/ReconsiderPrompt";
import type { ItemNavData } from "@/../utils/item-nav";
import { AlertBox, OutlineButton, PrimaryButton, StatusBox } from "@/app/ui";

type Phase = "intro" | "running" | "result";

const DRAFT_DEBOUNCE_MS = 1000;

// Zona waktu dikunci ke Jakarta supaya teks di server dan di browser sama persis.
function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function RegenNote({ status }: { status: AttemptStatus }) {
  if (!status.nextRegenAt || status.used === 0) return null;
  return (
    <p className="text-sm text-muted">
      Satu percobaan kembali pada{" "}
      <span className="text-fg-soft">{formatDateTime(status.nextRegenAt)} WIB</span>.
    </p>
  );
}

function AttemptsLeft({ status }: { status: AttemptStatus }) {
  if (status.maxAttempts == null || status.remaining == null) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">
        Percobaan tersisa: {status.remaining} dari {status.maxAttempts}
      </p>
      <RegenNote status={status} />
    </div>
  );
}

export default function QuizClient({
  quizId,
  categoryCode,
  categoryName,
  questionCount,
  durationMinutes,
  passMark,
  initialStatus,
  initialHasOpenAttempt,
  alreadyPassed,
  issuesCertificate,
  nav,
}: {
  quizId: string;
  categoryCode: string;
  categoryName: string;
  questionCount: number;
  durationMinutes: number | null;
  passMark: number;
  initialStatus: AttemptStatus;
  initialHasOpenAttempt: boolean;
  alreadyPassed: boolean;
  issuesCertificate: boolean;
  nav: ItemNavData;
}) {
  const [phase, setPhase] = useState<Phase>("intro");
  const [status, setStatus] = useState<AttemptStatus>(initialStatus);
  const [hasOpen, setHasOpen] = useState(initialHasOpenAttempt);
  const [passedBefore, setPassedBefore] = useState(alreadyPassed);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState(false);

  const [questions, setQuestions] = useState<QuizQuestionDTO[]>([]);
  const [initialAnswers, setInitialAnswers] = useState<AnswerMap>({});
  const [attemptKey, setAttemptKey] = useState(0);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<SubmitQuizSuccess | null>(null);
  const [showNextPrompt, setShowNextPrompt] = useState(false);
  const [showReconsider, setShowReconsider] = useState(false);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [tabNotice, setTabNotice] = useState<number | null>(null);

  const limited = status.maxAttempts != null;

  // Panah navigasi hanya tampil di luar fase mengerjakan supaya tidak sengaja keluar.
  const navEl = (
    <ItemNav prev={nav.prev} next={nav.next} nextLocked={nav.nextLocked && !passedBefore} />
  );

  const answersRef = useRef<AnswerMap>({});
  const submittingRef = useRef(false);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabSwitchesRef = useRef(0);

  const clearDraftTimer = useCallback(() => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
  }, []);

  // Autosave: simpan jawaban terakhir 1 detik setelah user berhenti memilih.
  const scheduleDraft = useCallback(
    (answers: AnswerMap) => {
      answersRef.current = answers;
      clearDraftTimer();
      draftTimerRef.current = setTimeout(() => {
        saveDraftAnswers(quizId, answersRef.current).catch(() => {});
      }, DRAFT_DEBOUNCE_MS);
    },
    [quizId, clearDraftTimer]
  );

  useEffect(() => clearDraftTimer, [clearDraftTimer]);

  const finalize = useCallback(
    async (answers: AnswerMap, auto: boolean) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      clearDraftTimer();
      setLocked(true);
      setError(null);

      let res: SubmitQuizResult;
      try {
        res = await submitQuiz(quizId, answers);
      } catch {
        setError("Terjadi kesalahan saat mengirim jawaban. Coba lagi.");
        if (auto) {
          // submittingRef sengaja tetap true: timer tidak boleh mengulang kirim otomatis.
          setFatal(true);
        } else {
          submittingRef.current = false;
          setLocked(false);
        }
        return;
      }

      if (!res.ok) {
        setError(res.error);
        if (auto || res.attemptClosed) {
          setFatal(true);
        } else {
          submittingRef.current = false;
          setLocked(false);
        }
        return;
      }

      setStatus(res.status);
      setHasOpen(false);
      if (res.passed) setPassedBefore(true);
      setResult(res);
      setPhase("result");
      if (res.categoryCompleted) setShowNextPrompt(true);
      if (res.reconsider) setShowReconsider(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [quizId, clearDraftTimer]
  );

  // Jendela kehilangan fokus (pindah tab/jendela): simpan draf langsung, catat di server,
  // lalu beri peringatan atau kirim otomatis saat batas tercapai.
  const onLeave = useCallback(async () => {
    if (submittingRef.current) return;

    let count = tabSwitchesRef.current + 1;
    tabSwitchesRef.current = count;
    setTabSwitches(count);

    clearDraftTimer();
    saveDraftAnswers(quizId, answersRef.current).catch(() => {});

    try {
      const res = await recordTabSwitch(quizId);
      // Server menyimpan hitungan sebenarnya (termasuk reload): ambil yang lebih besar.
      if (res.ok) count = Math.max(count, res.count);
    } catch {
      // Offline: pakai hitungan lokal.
    }
    tabSwitchesRef.current = Math.max(tabSwitchesRef.current, count);
    setTabSwitches(tabSwitchesRef.current);

    if (submittingRef.current) return;
    if (count >= MAX_TAB_SWITCHES) {
      void finalize(answersRef.current, true);
    } else {
      setTabNotice(count);
    }
  }, [quizId, clearDraftTimer, finalize]);

  useEffect(() => {
    if (phase !== "running") return;
    const handler = () => void onLeave();
    window.addEventListener("blur", handler);
    return () => window.removeEventListener("blur", handler);
  }, [phase, onLeave]);

  // Timer memakai jam perangkat. Saat habis, jawaban yang sudah terisi langsung dikirim.
  useEffect(() => {
    if (phase !== "running" || expiresAtMs == null) return;

    const tick = () => {
      const left = expiresAtMs - Date.now();
      setRemainingMs(Math.max(0, left));
      if (left <= 0) void finalize(answersRef.current, true);
    };

    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [phase, expiresAtMs, finalize]);

  async function start() {
    if (starting) return;
    setStarting(true);
    setError(null);

    let res: StartQuizResult;
    try {
      res = await startQuiz(quizId);
    } catch {
      setStarting(false);
      setError("Terjadi kesalahan saat memulai kuis. Coba lagi.");
      return;
    }
    setStarting(false);

    if (!res.ok) {
      setError(res.error);
      if (res.status) setStatus(res.status);
      if (res.attemptClosed) setHasOpen(false);
      return;
    }

    answersRef.current = res.draftAnswers;
    submittingRef.current = false;
    clearDraftTimer();

    setQuestions(res.questions);
    setInitialAnswers(res.draftAnswers);
    setExpiresAtMs(res.expiresAt ? new Date(res.expiresAt).getTime() : null);
    setRemainingMs(null);
    setStatus(res.status);
    setHasOpen(true);
    tabSwitchesRef.current = res.tabSwitches;
    setTabSwitches(res.tabSwitches);
    setTabNotice(res.tabSwitches > 0 ? res.tabSwitches : null);
    setLocked(false);
    setFatal(false);
    setResult(null);
    setShowNextPrompt(false);
    setShowReconsider(false);
    setAttemptKey((k) => k + 1);
    setPhase("running");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToIntro() {
    clearDraftTimer();
    setPhase("intro");
    setResult(null);
    setShowNextPrompt(false);
    setError(null);
    setFatal(false);
    setLocked(false);
    setHasOpen(false);
    setTabNotice(null);
  }

  if (phase === "intro") {
    const blocked = status.remaining !== null && status.remaining <= 0 && !hasOpen;

    if (blocked) {
      return (
        <div className="rounded-md border border-line bg-surface px-5 py-6">
          <p className="text-base font-medium">Percobaanmu habis</p>
          <div className="mt-2 space-y-2">
            <RegenNote status={status} />
            <p className="text-sm leading-relaxed text-muted">
              Pakai waktunya untuk membaca ulang materi dan membuka lab lagi.
            </p>
          </div>
          <OutlineButton href={`/materi/${categoryCode}`} className="mt-4 inline-block">
            Kembali ke daftar materi
          </OutlineButton>
          {navEl}
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {passedBefore && (
          <StatusBox tone="ok" className="px-4 py-3 text-sm text-ok">
            Kamu sudah lulus
            {issuesCertificate && (
              <>
                {" "}dan sertifikatmu sudah ada di{" "}
                <Link href="/sertifikat" className="underline">
                  Sertifikat Saya
                </Link>
              </>
            )}
            .{" "}
            {limited
              ? "Percobaan tambahan tetap memakai jatah dan tidak mengubah status lulusmu."
              : "Mengulang tidak mengubah status lulusmu."}
          </StatusBox>
        )}

        <div className="rounded-md border border-line bg-surface px-5 py-5">
          <h2 className="text-lg font-medium">Sebelum mulai</h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-fg-soft">
            <li>{questionCount} soal pilihan ganda, ditampilkan dalam satu halaman.</li>
            <li>
              {durationMinutes == null
                ? "Tidak ada batas waktu. Kerjakan dengan tenang sampai kamu siap mengirim jawaban."
                : `Waktu ${durationMinutes} menit. Saat waktu habis, jawaban yang sudah terisi langsung dikirim dan soal kosong dihitung salah.`}
            </li>
            <li>Lulus dengan minimal {passMark} dari {questionCount} jawaban benar (80%).</li>
            <li>
              {limited
                ? "Satu percobaan terpakai begitu kamu menekan Mulai. Menutup tab atau memuat ulang halaman tidak menghentikan waktu dan tidak mengembalikan percobaan."
                : "Kamu bisa mengulang kuis ini tanpa batas. Menutup tab atau memuat ulang halaman tidak menghentikan waktu."}
            </li>
            <li>
              Jawabanmu tersimpan otomatis selama mengerjakan. Kalau tab tertutup, kamu bisa melanjutkan
              dari jawaban terakhir selama waktu belum habis. Kalau waktu habis saat kamu pergi, jawaban
              yang tersimpan itulah yang dinilai.
            </li>
            <li>
              Tetap di halaman ini selama mengerjakan. Berpindah tab atau jendela, memuat ulang
              halaman, atau menutup tab lalu melanjutkan dihitung sebagai meninggalkan halaman.
              Kejadian ke-2 memberi peringatan, dan pada kejadian ke-{MAX_TAB_SWITCHES} jawabanmu
              dikirim otomatis.
            </li>
            <li>Jawaban benar dan penjelasannya muncul setelah kamu mengirim.</li>
          </ul>

          <div className="mt-5">
            <AttemptsLeft status={status} />
          </div>

          {hasOpen && (
            <AlertBox className="mt-4">
              Kamu punya percobaan yang masih berjalan. Melanjutkan tidak memakai percobaan baru dan
              jawaban terakhirmu dipulihkan, tapi waktunya tidak berhenti. Melanjutkan dihitung satu
              kali meninggalkan halaman.
            </AlertBox>
          )}

          {error && <p className="mt-4 text-sm text-danger">{error}</p>}

          <div className="mt-6 flex flex-wrap gap-3">
            <PrimaryButton
              type="button"
              size="lg"
              onClick={start}
              disabled={starting}
              className="disabled:opacity-60"
            >
              {starting ? "Menyiapkan…" : hasOpen ? "Lanjutkan percobaan" : "Mulai kuis"}
            </PrimaryButton>
            <OutlineButton href={`/materi/${categoryCode}`} wide>
              Kembali
            </OutlineButton>
          </div>
        </div>

        {navEl}
      </div>
    );
  }

  const lowTime = remainingMs != null && remainingMs <= 5 * 60 * 1000;

  return (
    <div>
      {phase === "result" && showReconsider && (
        <ReconsiderPrompt
          title="Kamu gagal 2 kali berturut-turut"
          message="Kamu belum lulus pada dua percobaan terakhir. Sebaiknya pelajari lagi materi sebelumnya dengan lebih teliti sebelum mencoba kuis ini lagi."
          categoryCode={categoryCode}
          dismissLabel="Tutup"
          onDismiss={() => setShowReconsider(false)}
        />
      )}

      {phase === "result" && result?.categoryCompleted && showNextPrompt && (
        <NextCategoryPrompt
          recommended={result.nextCategory}
          certificateCode={categoryCode}
          certificateName={categoryName}
          newlyEarned={result.newlyEarned}
          onClose={() => setShowNextPrompt(false)}
        />
      )}

      {phase === "running" && (
        <div className="sticky top-0 z-10 -mx-6 mb-6 border-b border-line bg-bg/95 px-6 py-3 backdrop-blur">
          {expiresAtMs != null && (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted">
              {locked && remainingMs === 0 ? "Waktu habis. Mengirim jawabanmu…" : "Sisa waktu"}
            </p>
            <p
              role="timer"
              className={`font-mono text-xl font-semibold tabular-nums ${
                lowTime ? "text-danger" : "text-fg"
              }`}
            >
              {remainingMs == null ? "--:--" : formatClock(remainingMs)}
            </p>
          </div>
          )}
          <p className="mt-1 text-xs text-muted">
            Meninggalkan halaman: {tabSwitches} dari {MAX_TAB_SWITCHES}
          </p>
        </div>
      )}

      {phase === "running" && tabNotice !== null && !fatal && !locked && (
        <AlertBox className="mb-6">
          <p className="text-sm">
            {tabNotice >= MAX_TAB_SWITCHES - 1
              ? `Peringatan: kamu sudah meninggalkan halaman ${tabNotice} kali. Sekali lagi, jawabanmu dikirim otomatis.`
              : `Kamu meninggalkan halaman kuis (${tabNotice} dari ${MAX_TAB_SWITCHES}). Tetap di halaman ini sampai selesai.`}
          </p>
          <OutlineButton onClick={() => setTabNotice(null)} className="mt-3">
            Mengerti
          </OutlineButton>
        </AlertBox>
      )}

      {fatal && (
        <StatusBox tone="danger" className="mb-6 px-5 py-4">
          <p className="text-sm text-danger">{error}</p>
          <OutlineButton onClick={backToIntro} className="mt-3">
            Kembali ke awal
          </OutlineButton>
        </StatusBox>
      )}

      {phase === "result" && result && (
        <StatusBox tone={result.passed ? "ok" : "danger"} className="mb-8 px-6 py-5">
          <p className={`text-2xl font-semibold ${result.passed ? "text-ok" : "text-danger"}`}>
            {result.score} dari {result.total} benar
          </p>
          <p className="mt-1 text-sm text-fg-soft">
            {result.passed
              ? "Lulus. Kamu menjawab di atas batas 80%."
              : `Belum lulus. Kamu butuh minimal ${passMark} jawaban benar.`}
          </p>
          {result.timedOut && (
            <p className="mt-2 text-sm text-muted">
              Waktu habis. Jawaban yang sudah terisi dikirim otomatis dan soal kosong dihitung salah.
            </p>
          )}

          {result.tabLimitReached && (
            <p className="mt-2 text-sm text-muted">
              Dikirim otomatis karena kamu meninggalkan halaman kuis {MAX_TAB_SWITCHES} kali.
            </p>
          )}

          {result.categoryCompleted && (
            <div className="mt-4 rounded-md border border-ok/40 bg-bg/60 px-4 py-3">
              <p className="text-sm font-medium text-ok">
                {result.newlyEarned
                  ? `Sertifikat ${categoryCode} didapat`
                  : `Sertifikat ${categoryCode} sudah kamu miliki`}
              </p>
              <p className="mt-1 text-sm text-fg-soft">{categoryName}</p>
              <Link
                href="/sertifikat"
                className="mt-3 inline-block rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-bg hover:bg-accent/90"
              >
                Lihat sertifikat
              </Link>
            </div>
          )}

          <div className="mt-4 text-muted">
            <AttemptsLeft status={result.status} />
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <PrimaryButton href={`/materi/${categoryCode}`} size="md">
              Kembali ke daftar materi
            </PrimaryButton>
            {(result.status.remaining === null || result.status.remaining > 0) && (
              <OutlineButton onClick={backToIntro} wide>
                {result.passed ? "Coba lagi untuk latihan" : "Siapkan percobaan berikutnya"}
              </OutlineButton>
            )}
          </div>
        </StatusBox>
      )}

      <MultipleChoiceQuiz
        key={attemptKey}
        layout="list"
        questions={questions}
        initialAnswers={initialAnswers}
        onAnswersChange={scheduleDraft}
        onFinish={(answers) => finalize(answers, false)}
        finishLabel="Kirim jawaban"
        locked={locked}
        errorMessage={fatal ? null : error}
        review={result?.review ?? null}
      />

      {phase === "result" && navEl}
    </div>
  );
}