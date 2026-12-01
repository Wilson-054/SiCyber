// Save as: utils/Quiz/A01/lab3/ssrf-url-import-simulator.tsx
"use client";

import { useState, useTransition } from "react";
import { CodeBlock, CodeBox, Label, Panel, PrimaryButton, SectionTitle, StatusBox, TextInput } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type { SsrfUrlImportCriteria, SsrfUrlImportFailureReason } from "./ssrf-url-import-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const FAILURE_HINTS: Record<SsrfUrlImportFailureReason, string> = {
  no_url_entered: "Kolom URL masih kosong.",
  invalid_url: "Itu bukan URL yang valid. Coba format seperti \"localhost\" atau \"http://127.0.0.1\".",
  external_url: "URL itu mengarah ke alamat publik biasa, bukan alamat internal. Coba alamat lain.",
};

export default function SsrfUrlImportSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: SsrfUrlImportCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [urlInput, setUrlInput] = useState("");
  const [lastResult, setLastResult] = useState<AttemptResult<"ssrf_url_import_simulation"> | null>(null);
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const result = await submitAttempt<"ssrf_url_import_simulation">(categoryId, exerciseId, urlInput);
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
      <SectionTitle>{criteria.app_name}: {criteria.feature_context}</SectionTitle>
      <p className="mb-3 text-xs text-muted">
        Server akan mencoba mengunjungi (fetch) URL apapun yang kamu masukkan di sini, persis seperti fitur impor
        gambar sungguhan, tanpa memvalidasi apakah alamat tujuannya memang boleh diakses.
      </p>

      <div className="flex gap-2">
        <TextInput
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://contoh.com/gambar.jpg"
          className="flex-1 font-mono"
        />
        <PrimaryButton
          size="sm"
          type="button"
          onClick={submit}
          disabled={isPending || !urlInput.trim()}
          className="disabled:opacity-50"
        >
          {isPending ? "Mengambil…" : "Impor dari URL Ini"}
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

          {lastResult.success && lastResult.leakedData && (
            <CodeBox className="font-mono">
              <p className="mb-1 text-accent">Alamat tujuan: {lastResult.matchedHost}</p>
              {Object.entries(lastResult.leakedData).map(([k, v]) => (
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