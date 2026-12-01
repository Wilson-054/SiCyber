// Save as: utils/Quiz/A09/lab1/log-injection-simulator.tsx
"use client";

import { useState } from "react";
import { CodeBlock, CodeBox, Label, Panel, PrimaryButton, SectionTitle, StatusBox } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type {
  LogInjectionCriteria,
  LogInjectionFailureReason,
} from "./log-injection-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const FAILURE_HINTS: Record<LogInjectionFailureReason, string> = {
  no_input_entered: "Kolom username masih kosong.",
  no_newline_used:
    "Belum ada baris baru di input kamu. Tekan Enter di dalam kolom ini untuk menyisipkan karakter baris baru (baris kedua akan dibaca sebagai entri log terpisah).",
  forged_entry_format_mismatch:
    "Belum ada baris yang benar-benar meniru bentuk entri log asli: timestamp (mis. 2026-10-17 09:14:05), lalu level seperti INFO/WARNING/ERROR, baru pesan bebas. Isi pesannya boleh apa saja yang penting bentuknya.",
};

export default function LogInjectionSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: LogInjectionCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [username, setUsername] = useState("");
  const [lastResult, setLastResult] = useState<AttemptResult<"log_injection_forge_entry"> | null>(
    null
  );
  const [isPending, setIsPending] = useState(false);

  const submit = async () => {
    setIsPending(true);
    try {
      const result = await submitAttempt<"log_injection_forge_entry">(categoryId, exerciseId, username);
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
      <SectionTitle>{criteria.app_name}: Form Login</SectionTitle>
      <p className="mb-3 text-xs leading-relaxed text-muted">{criteria.feature_context}</p>
      <p className="mb-3 text-xs text-muted">
        Endpoint: <code className="text-accent">{criteria.endpoint}</code>
      </p>
      <p className="mb-3 text-xs text-muted">
        Level log yang dikenali aplikasi ini:{" "}
        <code className="text-accent">{criteria.log_levels.join(", ")}</code> isi pesan setelah level bebas,
        tidak dibatasi kata tertentu.
      </p>

      <label className="mb-1 block text-xs text-muted">Username</label>
      <textarea
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        rows={5}
        spellCheck={false}
        placeholder="Isi username di sini tekan Enter untuk baris baru..."
        className="w-full rounded border border-line bg-bg px-3 py-2 font-mono text-xs leading-relaxed text-fg focus:border-accent/50 focus:outline-none"
      />

      <div className="mt-2 flex justify-end">
        <PrimaryButton
          size="sm"
          type="button"
          onClick={submit}
          disabled={isPending || !username.trim()}
          className="disabled:opacity-50"
        >
          {isPending ? "Mengirim…" : "Kirim Form Login"}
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

          {!lastResult.success && lastResult.reason !== "ok" && (
            <CodeBox>
              {FAILURE_HINTS[lastResult.reason]}
            </CodeBox>
          )}

          {lastResult.renderedLines && (
            <div className="mt-3 overflow-hidden rounded-md border border-line">
              <div className="border-b border-line bg-line px-3 py-1.5 font-mono text-[10px] uppercase tracking-wide text-muted">
                tail -f server.log
              </div>
              <pre className="overflow-x-auto bg-bg p-3 font-mono text-xs leading-relaxed">
                {lastResult.renderedLines.map((line, i) => {
                  const isForgedMatch = lastResult.success && i === lastResult.matchedLineIndex;
                  const isOtherForgedLine = i > 0 && !isForgedMatch;
                  return (
                    <div
                      key={i}
                      className={
                        i === 0 ? "text-muted" : isForgedMatch ? "text-ok" : "text-accent"
                      }
                    >
                      {line || " "}
                      {isForgedMatch && (
                        <span className="ml-2 text-[10px] text-danger">(entri palsu, tidak pernah terjadi)</span>
                      )}
                      {isOtherForgedLine && lastResult.success === false && (
                        <span className="ml-2 text-[10px] text-muted"> </span>
                      )}
                    </div>
                  );
                })}
              </pre>
            </div>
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