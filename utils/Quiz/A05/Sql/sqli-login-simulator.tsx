// Save as: app/components/Exercise/SqliLoginSimulator.tsx
"use client";

import { useState, useTransition } from "react";
import { CodeBlock, Label, Panel, PrimaryButton, SectionTitle, StatusBox, TextInput } from "@/app/ui";
import { submitAttempt } from "@/../utils/Quiz/attempts";
import type { SqliLoginCriteria } from "./sqli-evaluator";
import type { ProgressCounters } from "@/../utils/Quiz/exercise-progress";

type Feedback = {
  outcome: "success" | "failure";
  notification_message: string;
  explanation: string;
  implementation_notes: string | null;
};

export default function SqliLoginSimulator({
  categoryId,
  exerciseId,
  scenarioConfig,
  feedbackByOutcome,
  onCountersUpdate,
  onReconsiderPrompt,
}: {
  categoryId: string;
  exerciseId: string;
  scenarioConfig: { app_name?: string; login_label?: string };
  criteria: SqliLoginCriteria;
  feedbackByOutcome: Record<"success" | "failure", Feedback | undefined>;
  onCountersUpdate: (c: ProgressCounters) => void;
  onReconsiderPrompt: () => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [lastResult, setLastResult] = useState<null | { success: boolean; builtQuery: string }>(null);
  const [isPending, startTransition] = useTransition();

  const appName = scenarioConfig.app_name ?? "Aplikasi Simulasi";
  const loginLabel = scenarioConfig.login_label ?? "Login";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const result = await submitAttempt<"sqli_login_bypass">(categoryId, exerciseId, { username, password });
      setLastResult(result);
      if (result.counters) {
        onCountersUpdate(result.counters);
        if (result.counters.reconsiderPrompt) onReconsiderPrompt();
      }
    });
  };

  const activeFeedback = lastResult ? feedbackByOutcome[lastResult.success ? "success" : "failure"] : null;

  return (
    <Panel>
      <SectionTitle>
        {appName}: {loginLabel}
      </SectionTitle>

      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="mb-1 block text-xs text-muted">Username</label>
          <TextInput
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted">Password</label>
          <TextInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
          />
        </div>
        <PrimaryButton
          size="sm"
          type="submit"
          disabled={isPending}
          className="disabled:opacity-50"
        >
          {isPending ? "Memeriksa…" : "Masuk"}
        </PrimaryButton>
      </form>

      {lastResult && (
        <StatusBox
          tone={lastResult.success ? "ok" : "danger"}
          className={`mt-4 px-4 py-3 text-sm ${lastResult.success ? "text-ok" : "text-danger"}`}
        >
          <p className="font-medium">
            {activeFeedback?.notification_message ?? (lastResult.success ? "Berhasil." : "Gagal.")}
          </p>
          <p className="mt-2 text-fg-soft">{activeFeedback?.explanation}</p>
          {lastResult.success && activeFeedback?.implementation_notes && (
            <CodeBlock>
              {activeFeedback.implementation_notes}
            </CodeBlock>
          )}
          <p className="mt-3 font-mono text-[11px] text-muted">
            Query rentan yang terbentuk: <code className="text-accent">{lastResult.builtQuery}</code>
          </p>
        </StatusBox>
      )}
    </Panel>
  );
}