"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import MultipleChoiceQuiz from "@/../utils/Quiz/multiple-choice-quiz";
import { MAX_TAB_SWITCHES, type AttemptStatus } from "@/../utils/Quiz/quiz";
import type { AssessmentScore, AssessmentSummary } from "@/../utils/Quiz/assessment";
import type { AnswerMap } from "@/../utils/Quiz/types";
import {
  recordTabSwitch,
  saveDraftAnswers,
  startQuiz,
  submitQuiz,
  type QuizQuestionDTO,
  type StartQuizResult,
  type SubmitQuizResult,
} from "@/app/materi/[code]/kuis/[quizId]/actions";
import { AlertBox, OutlineButton, PrimaryButton, StatusBox } from "@/app/ui";

// Klien tes awal/akhir. Penjagaannya sama dengan kuis kategori (timer, batas
// meninggalkan halaman, autosave, urutan acak berseed) dan memakai server action
// yang sama. Bedanya: satu percobaan, tidak ada batas lulus, tidak ada review
// jawaban, dan nilai baru tampil setelah tes akhir selesai.

type Phase = "intro" | "running" | "result";
type AssessmentPhase = "pre" | "post";

const DRAFT_DEBOUNCE_MS = 1000;

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function ScoreLine({ label, value }: { label: string; value: AssessmentScore | null }) {
  // Dibulatkan ke 1 angka di belakang koma.
  const percent =
    value && value.total > 0
      ? (Math.round((value.score * 1000) / value.total) / 10).toLocaleString("id-ID")
      : null;
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-3 last:border-b-0">
      <span className="text-sm text-fg-soft">{label}</span>
      <span className="font-mono text-lg font-semibold tabular-nums text-fg">
        {value ? `${value.score} dari ${value.total}` : "Tidak ada data"}
        {percent !== null && <span className="ml-2 text-sm text-muted">({percent}%)</span>}
      </span>
    </div>
  );
}

function CompletedView({
  phase,
  summary,
  notes,
}: {
  phase: AssessmentPhase;
  summary: AssessmentSummary | null;
  notes: string[];
}) {
  return (
    <StatusBox tone="ok" className="px-6 py-5">
      <p className="text-xl font-semibold text-ok">
        {phase === "pre" ? "Tes awal selesai" : "Tes akhir selesai"}
      </p>

      {phase === "pre" ? (
        <p className="mt-2 text-sm text-fg-soft">
          Terima kasih. Jawabanmu sudah tersimpan. Nilai tes awal ditampilkan bersama nilai tes
          akhir setelah kamu menyelesaikan tes akhir.
        </p>
      ) : (
        <div className="mt-3">
          <ScoreLine label="Nilai tes awal" value={summary?.pre ?? null} />
          <ScoreLine label="Nilai tes akhir" value={summary?.post ?? null} />
        </div>
      )}

      {notes.map((note) => (
        <p key={note} className="mt-3 text-sm text-muted">
          {note}
        </p>
      ))}

      <div className="mt-5">
        <OutlineButton href="/materi" wide>
          Ke daftar kategori
        </OutlineButton>
      </div>
    </StatusBox>
  );
}

export default function AssessmentClient({
  quizId,
  phase: testPhase,
  questionCount,
  durationMinutes,
  initialStatus,
  initialHasOpenAttempt,
  initialCompleted,
  needsSettle,
  initialSummary,
}: {
  quizId: string;
  phase: AssessmentPhase;
  questionCount: number;
  durationMinutes: number | null;
  initialStatus: AttemptStatus;
  initialHasOpenAttempt: boolean;
  initialCompleted: boolean;
  needsSettle: boolean;
  initialSummary: AssessmentSummary | null;
}) {
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("intro");
  const [status, setStatus] = useState<AttemptStatus>(initialStatus);
  const [hasOpen, setHasOpen] = useState(initialHasOpenAttempt);
  const [completed, setCompleted] = useState(initialCompleted);
  const [summary, setSummary] = useState<AssessmentSummary | null>(initialSummary);
  const [notes, setNotes] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState(false);

  const [questions, setQuestions] = useState<QuizQuestionDTO[]>([]);
  const [initialAnswers, setInitialAnswers] = useState<AnswerMap>({});
  const [attemptKey, setAttemptKey] = useState(0);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [tabSwitches, setTabSwitches] = useState(0);
  const [tabNotice, setTabNotice] = useState<number | null>(null);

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

  // Percobaan yang waktunya habis saat user pergi belum dinilai. startQuiz menutupnya
  // dengan draf terakhir (dan menolak percobaan baru karena jatahnya satu), lalu
  // halaman dimuat ulang supaya hasilnya terbaca.
  useEffect(() => {
    if (!needsSettle) return;
    startQuiz(quizId)
      .catch(() => {})
      .finally(() => router.refresh());
  }, [needsSettle, quizId, router]);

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

      const resultNotes: string[] = [];
      if (res.timedOut) {
        resultNotes.push("Waktu habis. Jawaban yang sudah terisi dikirim otomatis dan soal kosong dihitung salah.");
      }
      if (res.tabLimitReached) {
        resultNotes.push(
          `Dikirim otomatis karena kamu meninggalkan halaman tes ${MAX_TAB_SWITCHES} kali.`
        );
      }

      setStatus(res.status);
      setHasOpen(false);
      setCompleted(true);
      setSummary(res.assessment);
      setNotes(resultNotes);
      setPhase("result");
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
      setError("Terjadi kesalahan saat memulai tes. Coba lagi.");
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
    setAttemptKey((k) => k + 1);
    setPhase("running");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (phase === "result") {
    return <CompletedView phase={testPhase} summary={summary} notes={notes} />;
  }

  if (phase === "intro") {
    if (needsSettle && !completed) {
      return (
        <div className="rounded-md border border-line bg-surface px-5 py-6 text-sm text-muted">
          Waktu tes sudah habis. Jawabanmu sedang dinilai…
        </div>
      );
    }

    const exhausted = status.remaining !== null && status.remaining <= 0 && !hasOpen;
    if (completed || exhausted) {
      return <CompletedView phase={testPhase} summary={summary} notes={[]} />;
    }

    return (
      <div className="rounded-md border border-line bg-surface px-5 py-5">
        <h2 className="text-lg font-medium">Sebelum mulai</h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-fg-soft">
          <li>{questionCount} soal pilihan ganda, ditampilkan dalam satu halaman.</li>
          <li>
            {durationMinutes == null
              ? "Tidak ada batas waktu. Kerjakan dengan tenang sampai kamu siap mengirim jawaban."
              : `Waktu ${durationMinutes} menit. Saat waktu habis, jawaban yang sudah terisi langsung dikirim dan soal kosong dihitung salah.`}
          </li>
          <li>
            Tes ini hanya dapat dikerjakan satu kali. Percobaan terpakai begitu kamu menekan Mulai.
            Menutup tab atau memuat ulang halaman tidak menghentikan waktu dan tidak memberi
            percobaan baru.
          </li>
          <li>
            Jawabanmu tersimpan otomatis selama mengerjakan. Kalau tab tertutup, kamu bisa
            melanjutkan dari jawaban terakhir selama waktu belum habis. Kalau waktu habis saat kamu
            pergi, jawaban yang tersimpan itulah yang dinilai.
          </li>
          <li>
            Tetap di halaman ini selama mengerjakan. Berpindah tab atau jendela, memuat ulang
            halaman, atau menutup tab lalu melanjutkan dihitung sebagai meninggalkan halaman.
            Kejadian ke-2 memberi peringatan, dan pada kejadian ke-{MAX_TAB_SWITCHES} jawabanmu
            dikirim otomatis.
          </li>
          <li>
            Jawaban benar tidak ditampilkan.{" "}
            {testPhase === "pre"
              ? "Nilai tes awal ditampilkan bersama nilai tes akhir setelah kamu menyelesaikan tes akhir."
              : "Setelah mengirim, nilai tes awal dan tes akhirmu ditampilkan."}
          </li>
          {testPhase === "pre" && (
            <li>Kerjakan tes ini sebelum mulai mempelajari materi.</li>
          )}
        </ul>

        {hasOpen && (
          <AlertBox className="mt-4">
            Kamu punya percobaan yang masih berjalan. Melanjutkan tidak memakai percobaan baru dan
            jawaban terakhirmu dipulihkan, tapi waktunya tidak berhenti. Melanjutkan dihitung satu
            kali meninggalkan halaman.
          </AlertBox>
        )}

        {error && <p className="mt-4 text-sm text-danger">{error}</p>}

        <div className="mt-6">
          <PrimaryButton
            type="button"
            size="lg"
            onClick={start}
            disabled={starting}
            className="disabled:opacity-60"
          >
            {starting ? "Menyiapkan…" : hasOpen ? "Lanjutkan tes" : "Mulai tes"}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  const lowTime = remainingMs != null && remainingMs <= 5 * 60 * 1000;

  return (
    <div>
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

      {tabNotice !== null && !fatal && !locked && (
        <AlertBox className="mb-6">
          <p className="text-sm">
            {tabNotice >= MAX_TAB_SWITCHES - 1
              ? `Peringatan: kamu sudah meninggalkan halaman ${tabNotice} kali. Sekali lagi, jawabanmu dikirim otomatis.`
              : `Kamu meninggalkan halaman tes (${tabNotice} dari ${MAX_TAB_SWITCHES}). Tetap di halaman ini sampai selesai.`}
          </p>
          <OutlineButton onClick={() => setTabNotice(null)} className="mt-3">
            Mengerti
          </OutlineButton>
        </AlertBox>
      )}

      {fatal && (
        <StatusBox tone="danger" className="mb-6 px-5 py-4">
          <p className="text-sm text-danger">{error}</p>
          <OutlineButton onClick={() => window.location.reload()} className="mt-3">
            Muat ulang halaman
          </OutlineButton>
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
        review={null}
      />
    </div>
  );
}