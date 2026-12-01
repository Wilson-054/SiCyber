// Save as: utils/Quiz/A06/lab1/file-upload-simulator.tsx
"use client";

import { useRef, useState } from "react";
import { CodeBlock, CodeBox, Label, Panel, PrimaryButton, SectionTitle, StatusBox } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type {
  FileUploadFailureReason,
  UnrestrictedFileUploadCriteria,
} from "./file-upload-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const FAILURE_HINTS: Record<FileUploadFailureReason, string> = {
  no_filename_entered: "Belum ada file yang dipilih.",
  no_extension_segment:
    "File ini tidak punya ekstensi sama sekali (tidak ada tanda titik pada namanya). Server butuh ekstensi untuk menentukan cara menjalankannya.",
  extension_not_executable:
    "Ekstensi pada nama file ini tidak termasuk yang dijalankan server sebagai program. File akan disimpan, tapi cuma diperlakukan sebagai dokumen biasa.",
};

export default function FileUploadSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: UnrestrictedFileUploadCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFilename, setSelectedFilename] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<AttemptResult<"unrestricted_file_upload_simulation"> | null>(
    null
  );
  const [visited, setVisited] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Hanya nama file yang kita pakai, isi file tidak pernah dibaca.
    setSelectedFilename(file ? file.name : null);
    setLastResult(null);
    setVisited(false);
  };

  const submit = async () => {
    if (!selectedFilename) return;
    setIsPending(true);
    setVisited(false);
    try {
      const result = await submitAttempt<"unrestricted_file_upload_simulation">(categoryId, exerciseId, selectedFilename);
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

  const wasStored =
    lastResult !== null &&
    lastResult.reason !== "no_filename_entered" &&
    lastResult.reason !== "no_extension_segment";
  const simulatedUrl = selectedFilename ? `/uploads/${selectedFilename}` : null;

  return (
    <Panel>
      <SectionTitle>{criteria.app_name}: Unggah Dokumen Klaim</SectionTitle>
      <p className="mb-4 text-xs leading-relaxed text-muted">{criteria.feature_context}</p>

      <p className="mb-2 text-xs text-muted">
        Tipe yang ditampilkan di form (hanya dicek di browser):{" "}
        <code className="text-accent">
          {criteria.declared_allowed_extensions.map((e) => `.${e}`).join(", ")}
        </code>
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFilePicked}
          className="flex-1 rounded border border-line bg-bg px-3 py-2 text-xs text-fg file:mr-3 file:rounded file:border-0 file:bg-line file:px-3 file:py-1.5 file:text-xs file:text-fg hover:file:bg-line/80"
        />
        <PrimaryButton
          size="sm"
          type="button"
          onClick={submit}
          disabled={isPending || !selectedFilename}
          className="disabled:opacity-50"
        >
          {isPending ? "Mengunggah…" : "Unggah File"}
        </PrimaryButton>
      </div>
      {selectedFilename && (
        <p className="mt-2 font-mono text-[11px] text-muted">
          Dipilih: <span className="text-fg">{selectedFilename}</span>
        </p>
      )}

      {lastResult && (
        <StatusBox
          tone={lastResult.success ? "ok" : "danger"}
          className={`mt-4 px-4 py-3 text-sm ${lastResult.success ? "text-ok" : "text-danger"}`}
        >
          <p className="font-medium">
            {activeFeedback?.notification_message ?? (lastResult.success ? "Berhasil." : "Belum berhasil.")}
          </p>
          <p className="mt-2 text-fg-soft">{activeFeedback?.explanation}</p>

          {lastResult.reason !== "ok" && (
            <CodeBox>
              {FAILURE_HINTS[lastResult.reason]}
            </CodeBox>
          )}

          {wasStored && simulatedUrl && (
            <p className="mt-3 font-mono text-xs text-muted">
              File tersimpan di: <span className="text-accent">{simulatedUrl}</span>
            </p>
          )}

          {lastResult.success && simulatedUrl && (
            <div className="mt-3">
              <button
                onClick={() => setVisited(true)}
                className="rounded border border-line px-3 py-1.5 text-xs text-fg hover:border-accent/50"
              >
                Kunjungi URL file ini
              </button>
            </div>
          )}

          {visited && lastResult.success && simulatedUrl && (
            <div className="mt-3 overflow-hidden rounded-md border border-line">
              <div className="flex items-center gap-2 border-b border-line bg-line px-3 py-2">
                <span className="h-2.5 w-2.5 rounded-full bg-danger" />
                <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                <span className="h-2.5 w-2.5 rounded-full bg-ok" />
                <div className="ml-2 flex-1 truncate rounded bg-bg px-2 py-1 font-mono text-[11px] text-muted">
                  {simulatedUrl}
                </div>
              </div>
              <div className="bg-bg p-4 font-mono text-xs leading-relaxed">
                <p className="text-muted">// {criteria.simulated_outcome.layanan}</p>
                <p className="mt-2 whitespace-pre-wrap text-ok">{criteria.simulated_outcome.info}</p>
              </div>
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