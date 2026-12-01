"use client";

import { useState, useTransition } from "react";
import { submitAttempt, type AttemptResult } from "@/../utils/Quiz/attempts";
import {
  previewProfileRequest,
  expectedFieldSets,
  type InfoExposureCriteria,
  type InfoExposureAttemptInput,
  type InfoExposureFailureReason,
  type InfoExposureStage1FailureReason,
} from "./info-exposure-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";
import {
  Panel,
  Label,
  SectionTitle,
  TextInput,
  PrimaryButton,
  CodeBox,
  CodeBlock,
  StatusBox,
} from "@/app/ui";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

const STAGE1_FAILURE_HINTS: Record<InfoExposureStage1FailureReason, string> = {
  no_id_entered: "Kolom ID masih kosong.",
  same_as_own_id: "Itu ID kamu sendiri, bukan itu yang mau kita buktikan. Coba ID lain.",
  id_not_found: "Tidak ada profil dengan ID itu. Coba angka lain.",
};

const FAILURE_HINTS: Record<InfoExposureFailureReason, string> = {
  invalid_input: "Isi kedua jawaban dulu sebelum mengirim.",
  stage1_not_completed: "Selesaikan tahap 1 dulu dengan ID akun lain yang valid.",
  owner_fields_wrong:
    "Jawaban 2a belum tepat. Field mana yang tampil di antarmuka, tetapi bukan hakmu untuk melihatnya karena data ini milik orang lain?",
  excess_fields_wrong:
    "Jawaban 2b belum tepat. Field mana yang tidak dibutuhkan untuk menampilkan profil, bahkan oleh pemilik akunnya sendiri?",
  both_wrong:
    "Jawaban 2a dan 2b belum tepat. 2a menanyakan siapa yang berhak atas data, 2b menanyakan data apa yang memang perlu dikirim.",
};

// Tipe reason dari AttemptResult bisa jatuh ke any bila tipe lab belum
// didaftarkan di attempts.ts, jadi lookup dibuat aman terhadap nilai apa pun
function getFailureHint(reason: unknown): string | undefined {
  if (typeof reason !== "string" || !(reason in FAILURE_HINTS)) return undefined;
  return FAILURE_HINTS[reason as InfoExposureFailureReason];
}

export default function InfoExposureSimulator({
  categoryId,
  exerciseId,
  criteria,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  criteria: InfoExposureCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [idInput, setIdInput] = useState("");
  const [stage1Failure, setStage1Failure] = useState<InfoExposureStage1FailureReason | null>(null);
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const [ownerInput, setOwnerInput] = useState("");
  const [excessInput, setExcessInput] = useState("");
  const [lastResult, setLastResult] = useState<AttemptResult<"info_exposure"> | null>(null);
  const [isPending, startTransition] = useTransition();

  const stage1Done = revealedId !== null;
  const endpoint = criteria.endpoint_template.replace("{id}", (revealedId ?? idInput.trim()) || "{id}");

  const sendRequest = () => {
    const result = previewProfileRequest(criteria, idInput);
    if (result.ok) {
      setStage1Failure(null);
      setRevealedId(idInput.trim());
    } else {
      setStage1Failure(result.reason);
      setRevealedId(null);
    }
  };

  const submit = () => {
    if (!revealedId) return;
    const payload: InfoExposureAttemptInput = {
      requested_id: revealedId,
      owner_fields: ownerInput,
      excess_fields: excessInput,
    };
    startTransition(async () => {
      const result = await submitAttempt<"info_exposure">(
        categoryId,
        exerciseId,
        JSON.stringify(payload)
      );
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

  const expected = expectedFieldSets(criteria);
  const response = stage1Done ? criteria.raw_response : null;

  return (
    <Panel>
      <SectionTitle>{criteria.app_name} · Respons Profil</SectionTitle>
      <p className="mb-4 text-xs text-muted">{criteria.feature_context}</p>

      {/* Tahap 1 */}
      <p className="mb-2 text-sm font-medium text-fg">Tahap 1: Kirim permintaan ke endpoint profil</p>
      <p className="mb-3 text-xs text-muted">
        Kamu login sebagai pengguna dengan ID <code className="text-accent">{criteria.logged_in_as_user_id}</code>.
        Endpoint: <code className="text-accent">GET {endpoint}</code>
      </p>

      <div className="flex gap-2">
        <TextInput
          value={idInput}
          onChange={(e) => setIdInput(e.target.value)}
          placeholder="Masukkan ID pengguna..."
          className="flex-1"
        />
        <PrimaryButton
          size="sm"
          onClick={sendRequest}
          disabled={!idInput.trim()}
          className="disabled:opacity-50"
        >
          Kirim Permintaan
        </PrimaryButton>
      </div>

      {stage1Failure && (
        <div className="mt-3 rounded bg-bg p-3 text-xs text-danger">
          {STAGE1_FAILURE_HINTS[stage1Failure]}
        </div>
      )}

      {/* Tahap 2 */}
      {response && (
        <div className="mt-6">
          <StatusBox tone="ok" className="px-4 py-3 text-sm text-ok">
            Server mengembalikan data profil akun ID {revealedId}. Sekarang bandingkan tampilan antarmuka dengan
            respons mentahnya.
          </StatusBox>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded bg-bg p-3">
              <p className="mb-2 text-xs text-muted">Yang tampil di antarmuka</p>
              <div className="font-mono text-xs text-fg-soft">
                {criteria.ui_displayed_fields.map((f) => (
                  <p key={f}>
                    <span className="text-accent">{f}</span>: {String(response[f])}
                  </p>
                ))}
              </div>
            </div>
            <div className="rounded bg-bg p-3">
              <p className="mb-2 text-xs text-muted">Respons mentah dari API</p>
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs text-fg-soft">
                {JSON.stringify(response, null, 2)}
              </pre>
            </div>
          </div>

          <p className="mb-2 mt-6 text-sm font-medium text-fg">Tahap 2: Dua pertanyaan, satu respons</p>

          <label className="mb-1 block text-xs text-muted">
            2a. Dari field yang tampil di antarmuka, mana yang bocor karena kamu bukan pemilik datanya?
          </label>
          <TextInput
            value={ownerInput}
            onChange={(e) => setOwnerInput(e.target.value)}
            placeholder="Nama field, pisahkan dengan koma"
            className="mb-4"
          />

          <label className="mb-1 block text-xs text-muted">
            2b. Field mana pada respons mentah yang tidak dibutuhkan untuk menampilkan profil dan tidak seharusnya
            dikirim ke siapa pun, termasuk pemilik akunnya?
          </label>
          <div className="flex gap-2">
            <TextInput
              value={excessInput}
              onChange={(e) => setExcessInput(e.target.value)}
              placeholder="Nama field, pisahkan dengan koma"
              className="flex-1"
            />
            <PrimaryButton
              size="sm"
              onClick={submit}
              disabled={isPending || !ownerInput.trim() || !excessInput.trim()}
              className="disabled:opacity-50"
            >
              {isPending ? "Mengirim…" : "Kirim Jawaban"}
            </PrimaryButton>
          </div>
        </div>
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

          {!lastResult.success && lastResult.reason !== "ok" && (
            <CodeBox>{getFailureHint(lastResult.reason)}</CodeBox>
          )}

          {lastResult.success && (
            <CodeBox className="font-mono">
              <p>
                <span className="text-accent">CWE-200</span> (bocor karena bukan hakmu):{" "}
                {expected.ownerFields.join(", ")}
              </p>
              <p className="mt-1">
                <span className="text-accent">CWE-201</span> (berlebih, tidak perlu dikirim):{" "}
                {expected.excessFields.join(", ")}
              </p>
            </CodeBox>
          )}

          {lastResult.success && activeFeedback?.implementation_notes && (
            <CodeBlock>{activeFeedback.implementation_notes}</CodeBlock>
          )}
        </StatusBox>
      )}
    </Panel>
  );
}