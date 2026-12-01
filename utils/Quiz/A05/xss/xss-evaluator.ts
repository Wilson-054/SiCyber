
export type StoredXssCriteria = {
  type: "stored_xss_comment_injection";
  app_name: string;
  vulnerable_sink: string;
  target_action: string;
};

export type StoredXssFailureReason = "no_payload" | "script_tag_ignored" | "no_match";

export type StoredXssAttemptResult = {
  success: boolean;
  reason: StoredXssFailureReason | "ok";
};

export function evaluateStoredXssAttempt(
  criteria: StoredXssCriteria,
  comment: string
): StoredXssAttemptResult {
  const trimmed = comment.trim();

  if (!trimmed) {
    return { success: false, reason: "no_payload" };
  }

  const hasEventHandlerPayload = /<[a-z][a-z0-9]*\b[^>]*\son[a-z]+\s*=/i.test(trimmed);
  if (hasEventHandlerPayload) {
    return { success: true, reason: "ok" };
  }

  const hasScriptTag = /<script[\s>]/i.test(trimmed);
  if (hasScriptTag) {
    return { success: false, reason: "script_tag_ignored" };
  }

  return { success: false, reason: "no_match" };
}