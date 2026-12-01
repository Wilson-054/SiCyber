// Save as: utils/Quiz/A01/lab2/csrf-transfer-simulator.tsx
"use client";

import { useState, useTransition } from "react";
import { CodeBlock, CodeBox, Label, Panel, PrimaryButton, SectionTitle, StatusBox } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type { CsrfTransferCriteria, CsrfTransferFailureReason } from "./CRSF-transfer-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const FAILURE_HINTS: Record<CsrfTransferFailureReason, string> = {
  no_payload: "Textarea masih kosong. Tulis halaman HTML yang memuat form transfer.",
  no_form_to_transfer_endpoint:
    "Belum ada <form> dengan action mengarah ke endpoint /transfer. Pastikan atributnya benar.",
  wrong_target_account:
    "Hidden input 'to_account' belum ada, atau nilainya belum sesuai rekening tujuan penyerang.",
  wrong_amount: "Hidden input 'amount' belum ada, atau nilainya belum sesuai jumlah yang ditentukan.",
  no_auto_submit:
    "Form kamu sudah benar isinya, tapi korban tidak akan pernah mengklik apapun. Form ini perlu ter-submit otomatis lewat script.",
};

// Scaffold awal: strukturnya sudah lengkap (form -> /transfer, auto-submit
// lewat script), user cuma perlu mengganti dua nilai placeholder di bawah
// jadi nilai yang benar sesuai skenario (target_account_attacker & amount).
function buildStarterPayload(criteria: CsrfTransferCriteria): string {
  return `<form id="csrf-form" action="https://${criteria.app_name.toLowerCase().replace(/\s+/g, "")}.example/transfer" method="POST">
  <input type="hidden" name="to_account" value="">
  <input type="hidden" name="amount" value="">
</form>
<script>
  document.getElementById('csrf-form').submit();
</script>`;
}

export default function CsrfTransferSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: CsrfTransferCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [payload, setPayload] = useState(() => buildStarterPayload(criteria));
  const [lastResult, setLastResult] = useState<AttemptResult<"csrf_fund_transfer"> | null>(null);
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const result = await submitAttempt<"csrf_fund_transfer">(categoryId, exerciseId, payload);
      setLastResult(result);
      if (result.counters) {
        onCountersUpdate(result.counters);
        if (result.counters.reconsiderPrompt) onReconsiderPrompt();
      }
    });
  };

  const activeFeedback = lastResult
    ? feedbackByOutcome[lastResult.success ? "success" : "failure"]
    : null;

  return (
    <Panel>
      <SectionTitle>{criteria.app_name}: Halaman Jahat Pihak Ketiga</SectionTitle>
      <p className="mb-3 text-xs text-muted">
        Sesi korban di {criteria.app_name} masih aktif, coba ransfer dana ke rekening{" "}
        <code className="text-accent">{criteria.target_account_attacker}</code> sejumlah{" "}
        <code className="text-accent">{criteria.transfer_amount}</code> terkirim otomatis begitu korban membuka
        halaman ini, tanpa perlu mengklik apapun.
      </p>

      <textarea
        value={payload}
        onChange={(e) => setPayload(e.target.value)}
        rows={8}
        className="w-full rounded border border-line bg-bg px-3 py-2 font-mono text-xs text-fg-soft focus:border-accent/50 focus:outline-none"
      />

      <div className="mt-2 flex justify-end">
        <button
          onClick={() => setPayload(buildStarterPayload(criteria))}
          className="text-xs text-muted underline hover:text-fg-soft"
        >
          Reset ke template awal
        </button>
      </div>

      <PrimaryButton
        size="sm"
        type="button"
        onClick={submit}
        disabled={isPending || !payload.trim()}
        className="mt-3 disabled:opacity-50"
      >
        {isPending ? "Menguji…" : "Simulasikan Korban Membuka Halaman Ini"}
      </PrimaryButton>

      {lastResult && (
        <StatusBox
          tone={lastResult.success ? "ok" : "danger"}
          className={`mt-4 px-4 py-3 text-sm ${lastResult.success ? "text-ok" : "text-danger"}`}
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