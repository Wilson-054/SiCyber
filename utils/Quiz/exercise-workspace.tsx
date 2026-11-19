"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import HintPanel from "@/../utils/Quiz/hint-panel";
import SqliLoginSimulator from "./A05/Sql/sqli-login-simulator";
import IdorProfileSimulator from "./A01/lab1/idor-profile-simulator";
import XxeSimulator from "./A02/xxe-simulator";
import CsrfTransferSimulator from "./A01/lab2/CRSF-simulator-simulator";
import SsrfUrlImportSimulator from "./A01/lab3/ssrf-url-import-simulator";
import ReconsiderPrompt from "@/../utils/Quiz/ReconsiderPrompt";
import LogInjectionSimulator from "./A09/log-injection-simulator";
import FileUploadSimulator from "./A06/file-upload-simulator";
import SessionFixationLoginSimulator from "./A07/session-fixation-login-simulator";
import CertificateAwardedModal from "@/app/components/Materi/CertificateAwardedModal";
import type { AwardedCertification } from "@/../utils/certifications";
import type { ProgressCounters } from "../Quiz/exercise-progress";
import type { ExerciseCriteria } from "@/../utils/Quiz/types";
import FailOpenSimulator from "./A10/fail-open-simulator";
import StoredXssSimulator from "./A05/xss/xss-simulator";

type Hint = { id: string; hint_order: number; content: string };
type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};
type Counters = {
  hints_used: number;
  attempts_count: number;
  exercise_completed: boolean;
};

const REDIRECT_DELAY_SECONDS = 15;

function statusLabel(c: Counters): string {
  if (c.exercise_completed) return "Selesai";
  if (c.attempts_count > 0) return "Sedang dikerjakan";
  return "Belum dimulai";
}

export default function ExerciseWorkspace({
  categoryId,
  categoryCode,
  exerciseId,
  hints,
  scenarioConfig,
  criteria,
  feedbackByOutcome,
  initialCounters,
}: {
  categoryId: string;
  categoryCode: string;
  exerciseId: string;
  hints: Hint[];
  scenarioConfig: { app_name?: string; login_label?: string };
  criteria: ExerciseCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  initialCounters: Counters;
  /** Tidak lagi dipakai: prompt kategori berikutnya hanya muncul setelah post test. */
  isLastExercise?: boolean;
}) {
  const router = useRouter();
  const [counters, setCounters] = useState<Counters>(initialCounters);
  const [showReconsider, setShowReconsider] = useState(false);
  const [redirectSecondsLeft, setRedirectSecondsLeft] = useState<number | null>(null);
  const [newCertifications, setNewCertifications] = useState<AwardedCertification[]>([]);
  const [showCertModal, setShowCertModal] = useState(false);

  const mergeCounters = (c: ProgressCounters) => {
    setCounters((prev) => ({
      hints_used: c.hints_used ?? prev.hints_used,
      attempts_count: c.attempts_count ?? prev.attempts_count,
      exercise_completed: c.exercise_completed ?? prev.exercise_completed,
    }));
  };

  const handleCountersUpdate = (c: ProgressCounters) => {
    const justCompleted = c.exercise_completed === true && !counters.exercise_completed;
    mergeCounters(c);

    if (c.newCertifications && c.newCertifications.length > 0) {
      setNewCertifications(c.newCertifications);
      setShowCertModal(true);
    }

    if (!justCompleted) return;

    setShowReconsider(false);
    setRedirectSecondsLeft(REDIRECT_DELAY_SECONDS);
  };

  useEffect(() => {
    if (redirectSecondsLeft === null) return;
    if (redirectSecondsLeft <= 0) {
      router.push(`/materi/${categoryCode}`);
      return;
    }
    const timer = setTimeout(() => setRedirectSecondsLeft((s) => (s ?? 1) - 1), 1000);
    return () => clearTimeout(timer);
  }, [redirectSecondsLeft, router, categoryCode]);

  const simulatorProps = {
    categoryId,
    exerciseId,
    scenarioConfig,
    feedbackByOutcome,
    onCountersUpdate: handleCountersUpdate,
    onReconsiderPrompt: () => setShowReconsider(true),
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-4 font-mono text-xs text-[#8B949E]">
        <span>Percobaan: {counters.attempts_count}</span>
        <span>Hint dipakai: {counters.hints_used}</span>
        <span className="text-[#F0883E]">Status: {statusLabel(counters)}</span>
      </div>

      {redirectSecondsLeft !== null && (
        <div className="mb-6 flex items-center justify-between rounded-md border border-[#238636]/40 bg-[#238636]/10 px-5 py-4 text-sm text-[#3FB950]">
          <span>
            Latihan selesai! Mengarahkan kembali ke daftar materi dalam {redirectSecondsLeft} detik...
          </span>
          <button
            onClick={() => setRedirectSecondsLeft(null)}
            className="rounded border border-[#238636]/40 px-3 py-1 text-xs hover:bg-[#238636]/20"
          >
            Batalkan
          </button>
        </div>
      )}

      {showReconsider && (
        <ReconsiderPrompt categoryCode={categoryCode} onDismiss={() => setShowReconsider(false)} />
      )}

      {showCertModal && (
        <CertificateAwardedModal
          certifications={newCertifications}
          onClose={() => setShowCertModal(false)}
        />
      )}

      <HintPanel
        hints={hints}
        categoryId={categoryId}
        exerciseId={exerciseId}
        initialHintsUsed={initialCounters.hints_used}
        onCountersUpdate={(c: ProgressCounters) => {
          mergeCounters(c);
          if (c.reconsiderPrompt) setShowReconsider(true);
        }}
      />

      {criteria.type === "sqli_login_bypass" && (
        <SqliLoginSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "fail_open_authz_bypass" && (
        <FailOpenSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "session_fixation_login" && (
        <SessionFixationLoginSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "log_injection_forge_entry" && (
        <LogInjectionSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "stored_xss_comment_injection" && (
        <StoredXssSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "ssrf_url_import_simulation" && (
        <SsrfUrlImportSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "xxe_local_file_read" && (
        <XxeSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "unrestricted_file_upload_simulation" && (
        <FileUploadSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "idor_profile_access" && (
        <IdorProfileSimulator {...simulatorProps} criteria={criteria} />
      )}
      {criteria.type === "csrf_fund_transfer" && (
        <CsrfTransferSimulator {...simulatorProps} criteria={criteria} />
      )}
    </div>
  );
}