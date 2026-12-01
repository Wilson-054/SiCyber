// Save as: utils/Quiz/A05/lab2/stored-xss-simulator.tsx
"use client";

import { useState, useTransition } from "react";
import { CodeBlock, CodeBox, Label, Panel, PrimaryButton, SectionTitle, StatusBox } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type {
  StoredXssCriteria,
  StoredXssFailureReason,
} from "@/../utils/Quiz/A05/xss/xss-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const FAILURE_HINTS: Record<StoredXssFailureReason, string> = {
  no_payload: "Kolom komentar masih kosong. Coba sisipkan tag HTML dengan atribut event handler.",
  script_tag_ignored:
    "Kamu mengirim tag <script>, tapi browser modern tidak mengeksekusi tag <script> yang disisipkan lewat innerHTML. Coba cara lain yang memicu eksekusi lewat atribut event, bukan lewat tag <script> langsung.",
  no_match:
    "Komentar ini akan ditampilkan apa adanya sebagai teks/HTML biasa, tapi belum ada bagian yang benar-benar memicu eksekusi JavaScript.",
};

export default function StoredXssSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: StoredXssCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [comment, setComment] = useState("");
  const [lastResult, setLastResult] = useState<AttemptResult<"stored_xss_comment_injection"> | null>(null);
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const result = await submitAttempt<"stored_xss_comment_injection">(categoryId, exerciseId, comment);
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
      <SectionTitle>{criteria.app_name}: Kolom Komentar</SectionTitle>
      <p className="mb-3 text-xs text-muted">
        Komentar ini akan disimpan dan ditampilkan ke pengguna lain lewat{" "}
        <code className="text-accent">{criteria.vulnerable_sink}</code> tanpa encoding.
      </p>

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={3}
        className="w-full rounded border border-line bg-bg px-3 py-2 font-mono text-xs text-fg-soft focus:border-accent/50 focus:outline-none"
        placeholder="Tulis komentar..."
      />

      <PrimaryButton
        size="sm"
        type="button"
        onClick={submit}
        disabled={isPending || !comment.trim()}
        className="mt-3 disabled:opacity-50"
      >
        {isPending ? "Mengirim…" : "Kirim Komentar"}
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