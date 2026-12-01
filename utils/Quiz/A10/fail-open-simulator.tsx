// Save as: utils/Quiz/A10/lab1/fail-open-simulator.tsx
"use client";

import { useState } from "react";
import { CodeBlock, CodeBox, Label, Panel, PrimaryButton, SectionTitle, StatusBox, TextInput } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type {
  FailOpenAuthzCriteria,
  FailOpenFailureReason,
} from "./fail-open-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const FAILURE_HINTS: Record<FailOpenFailureReason, string> = {
  no_id_entered: "Kolom ID dokumen masih kosong.",
  document_not_found: "Tidak ada dokumen yang cocok dengan ID itu, bahkan setelah mengabaikan huruf besar/kecil dan spasi.",
  normal_allowed_access:
    "Dokumen ini memang boleh kamu akses secara sah. Ini bukan bypass. Coba dokumen yang butuh izin admin",
  normal_denied_access:
    "Layanan otorisasi berhasil memproses ID ini dan dengan tegas menolak. Belum ada yang error di sini. Coba ubah sedikit BENTUK ID-nya (bukan isinya) dan kirim lagi.",
  disrupted_allowed_trivial:
    "Kamu berhasil membuat layanan otorisasi error, tapi dokumen ini memang sudah boleh kamu akses secara sah, jadi ini bukan demonstrasi bypass yang berarti. Coba pakai trik yang sama pada dokumen yang butuh izin admin.",
};

export default function FailOpenSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: FailOpenAuthzCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [documentId, setDocumentId] = useState("");
  const [lastResult, setLastResult] = useState<AttemptResult<"fail_open_authz_bypass"> | null>(
    null
  );
  const [isPending, setIsPending] = useState(false);

  const submit = async () => {
    setIsPending(true);
    try {
      const result = await submitAttempt<"fail_open_authz_bypass">(categoryId, exerciseId, documentId);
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

  const decisionColor = lastResult?.appDecision === "granted" ? "text-ok" : "text-danger";

  return (
    <Panel>
      <SectionTitle>{criteria.app_name}: Pembuka Dokumen</SectionTitle>
      <p className="mb-3 text-xs leading-relaxed text-muted">{criteria.feature_context}</p>
      <p className="mb-4 text-xs text-muted">
        Endpoint: <code className="text-accent">{criteria.endpoint}</code>. Login sebagai:{" "}
        <code className="text-accent">{criteria.logged_in_as}</code>
      </p>

      <div className="mb-4 rounded border border-line bg-bg p-3">
        <p className="mb-2 text-xs text-muted">Daftar dokumen di sistem:</p>
        <ul className="space-y-1">
          {criteria.documents.map((d) => (
            <li key={d.id} className="font-mono text-xs">
              <code className="text-accent">{d.id}</code>
              <span className="ml-2 text-fg">{d.title}</span>
              <span className={`ml-2 ${d.authz_result === "denied" ? "text-danger" : "text-ok"}`}>
                {d.authz_result === "denied" ? "butuh izin admin" : "boleh diakses"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex gap-2">
        <TextInput
          value={documentId}
          onChange={(e) => setDocumentId(e.target.value)}
          placeholder="ID dokumen..."
          spellCheck={false}
          className="flex-1 font-mono"
        />
        <PrimaryButton
          size="sm"
          type="button"
          onClick={submit}
          disabled={isPending || !documentId.trim()}
          className="disabled:opacity-50"
        >
          {isPending ? "Membuka…" : "Buka Dokumen"}
        </PrimaryButton>
      </div>

      {lastResult && (
        <StatusBox
          tone={lastResult.success ? "ok" : "danger"}
          className={`mt-4 px-4 py-3 text-sm ${lastResult.success ? "text-ok" : "text-danger"}`}
        >
          <p className="font-medium">
            {activeFeedback?.notification_message ?? (lastResult.success ? "Berhasil." : "Belum berhasil.")}
          </p>
          <p className="mt-2 text-fg-soft">{activeFeedback?.explanation}</p>

          {/* Banner error yang mencolok, terpisah dari status ALLOW/DENY
              biasa, supaya inti pembelajarannya (error diperlakukan
              sebagai izin) kelihatan jelas. */}
          {lastResult.serviceErrored && (
            <div className="mt-3 rounded-md border border-accent/50 bg-accent/10 p-3">
              <p className="font-mono text-xs font-medium text-accent">
                ⚠️ Layanan otorisasi gagal memproses permintaan ini (internal error)
              </p>
              <p className="mt-1 text-xs text-fg-soft">
                Bentuk ID yang kamu kirim tidak dikenali layanan otorisasi, sehingga ia tidak sempat menjawab
                ALLOW maupun DENY. Karena aplikasi ini <strong>fail-open</strong>, kegagalan itu tetap
                diperlakukan sebagai izin diberikan.
              </p>
            </div>
          )}

          {lastResult.authzStatus !== null && (
            <CodeBox className="font-mono">
              <p className="text-muted">
                Keputusan aplikasi:{" "}
                <span className={decisionColor}>
                  {lastResult.appDecision === "granted" ? "AKSES DIBERIKAN" : "AKSES DITOLAK"}
                </span>
              </p>
            </CodeBox>
          )}

          {lastResult.reason !== "ok" && (
            <CodeBox>
              {FAILURE_HINTS[lastResult.reason as FailOpenFailureReason]}
            </CodeBox>
          )}

          {lastResult.documentTitle && (
            <CodeBox className="font-mono">
              <p>
                <span className="text-accent">judul</span>: {lastResult.documentTitle}
              </p>
              {lastResult.documentContent && (
                <p className="mt-1">
                  <span className="text-accent">isi</span>: {lastResult.documentContent}
                </p>
              )}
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