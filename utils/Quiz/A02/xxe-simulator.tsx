// Save as: utils/Quiz/A02/xxe/xxe-simulator.tsx
"use client";

import { useState, useTransition } from "react";
import { CodeBlock, CodeBox, Label, Panel, PrimaryButton, SectionTitle, StatusBox } from "@/app/ui";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import type { XxeFailureReason, XxeLocalFileReadCriteria } from "./xxe-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const MAX_XML_LENGTH = 5000;

const FAILURE_HINTS: Record<XxeFailureReason, string> = {
  no_xml_entered: "Dokumen XML masih kosong.",
  malformed_xml: "Dokumen ini belum terlihat seperti XML yang valid. Pastikan diawali tag pembuka.",
  no_doctype_or_entity:
    "Belum ada DOCTYPE dengan deklarasi <!ENTITY ... SYSTEM \"...\"> di dokumenmu.",
  entity_not_used:
    "Entity sudah dideklarasikan, tapi belum dirujuk (&nama;) di dalam elemen yang direfleksikan kembali oleh server.",
  unsupported_scheme: "Skema URI pada SYSTEM belum didukung di simulasi ini. Coba skema file.",
  file_not_found: "Path yang kamu rujuk tidak ditemukan di server simulasi ini. Coba path lain.",
  non_target_file:
    "Kamu berhasil membuat parser membaca sebuah file, tapi ini bukan file yang jadi target latihan ini. Coba path lain.",
};

export default function XxeSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: XxeLocalFileReadCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [xmlInput, setXmlInput] = useState(criteria.default_xml ?? "");
  const [lastResult, setLastResult] = useState<AttemptResult<"xxe_local_file_read"> | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const submit = () => {
    startTransition(async () => {
      const result = await submitAttempt<"xxe_local_file_read">(categoryId, exerciseId, xmlInput);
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

  // Entity dideklarasikan & file terbaca, meski bukan file target, tetap
  // tampilkan isinya sebagai sinyal "kamu di jalur yang benar".
  const showRevealedContent =
    lastResult && lastResult.reason !== "ok" && lastResult.revealedContent;

  return (
    <Panel>
      <SectionTitle>{criteria.app_name}: Impor Profil</SectionTitle>
      <p className="mb-3 text-xs leading-relaxed text-muted">{criteria.feature_context}</p>
      <p className="mb-3 text-xs text-muted">
        Endpoint: <code className="text-accent">{criteria.endpoint}</code>
      </p>

      <textarea
        value={xmlInput}
        onChange={(e) => setXmlInput(e.target.value.slice(0, MAX_XML_LENGTH))}
        rows={10}
        spellCheck={false}
        placeholder="Tulis dokumen XML di sini..."
        className="w-full rounded border border-line bg-bg px-3 py-2 font-mono text-xs leading-relaxed text-fg focus:border-accent/50 focus:outline-none"
      />
      <div className="mt-1 text-right font-mono text-[10px] text-muted">
        {xmlInput.length} / {MAX_XML_LENGTH}
      </div>

      <div className="mt-2 flex justify-end">
        <PrimaryButton
          size="sm"
          type="button"
          onClick={submit}
          disabled={isPending || !xmlInput.trim()}
          className="disabled:opacity-50"
        >
          {isPending ? "Mengirim…" : "Kirim Dokumen XML"}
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

          {showRevealedContent && (
            <CodeBlock className="font-mono">
              <span className="text-accent">
                &lt;{lastResult.revealedElement}&gt;
              </span>{" "}
              {lastResult.revealedContent}
            </CodeBlock>
          )}

          {lastResult.success && lastResult.revealedContent && (
            <CodeBlock className="font-mono">
              <span className="text-accent">
                &lt;{lastResult.revealedElement}&gt;
              </span>{" "}
              {lastResult.revealedContent}
            </CodeBlock>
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