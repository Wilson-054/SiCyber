export type InfoExposureCriteria = {
  type: "info_exposure";
  app_name: string;
  feature_context: string;
  endpoint_template: string;
  logged_in_as_user_id: number;
  target_user_id: number;
  ui_displayed_fields: string[];
  needed_by_client_fields: string[];
  raw_response: Record<string, string | number>;
};

// Input yang dikirim klien ke server action, dibungkus sebagai string JSON
export type InfoExposureAttemptInput = {
  requested_id: string;
  owner_fields: string;
  excess_fields: string;
};

// ---------------------------------------------------------------------------
// Tahap 1: simulasi request ke endpoint profil (murni, tidak dihitung
// sebagai attempt)
// ---------------------------------------------------------------------------

export type InfoExposureStage1FailureReason = "no_id_entered" | "same_as_own_id" | "id_not_found";

export type InfoExposureStage1Result =
  | { ok: true; response: Record<string, string | number> }
  | { ok: false; reason: InfoExposureStage1FailureReason };

export function previewProfileRequest(
  criteria: InfoExposureCriteria,
  requestedIdInput: string
): InfoExposureStage1Result {
  const trimmed = requestedIdInput.trim();
  if (!trimmed) {
    return { ok: false, reason: "no_id_entered" };
  }

  const requestedId = Number(trimmed);
  if (!Number.isInteger(requestedId)) {
    return { ok: false, reason: "id_not_found" };
  }

  if (requestedId === criteria.logged_in_as_user_id) {
    return { ok: false, reason: "same_as_own_id" };
  }

  if (requestedId !== criteria.target_user_id) {
    return { ok: false, reason: "id_not_found" };
  }

  return { ok: true, response: criteria.raw_response };
}

// ---------------------------------------------------------------------------
// Tahap 2: penilaian jawaban 2a (CWE-200) dan 2b (CWE-201)
// ---------------------------------------------------------------------------

export function parseFieldList(raw: string): string[] {
  const parts = raw
    .toLowerCase()
    .replace(/["'`]/g, "")
    .split(/[\s,;]+/)
    .filter((p) => p.length > 0);
  return Array.from(new Set(parts));
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((x) => setB.has(x));
}

// Jawaban benar dihitung dari data skenario, tidak disimpan terpisah
export function expectedFieldSets(criteria: InfoExposureCriteria): {
  ownerFields: string[];
  excessFields: string[];
} {
  const needed = new Set(criteria.needed_by_client_fields);
  return {
    ownerFields: criteria.ui_displayed_fields,
    excessFields: Object.keys(criteria.raw_response).filter((k) => !needed.has(k)),
  };
}

export type InfoExposureFailureReason =
  | "invalid_input"
  | "stage1_not_completed"
  | "owner_fields_wrong"
  | "excess_fields_wrong"
  | "both_wrong";

export type InfoExposureAttemptResult = {
  success: boolean;
  reason: InfoExposureFailureReason | "ok";
};

export function evaluateInfoExposureAttempt(
  criteria: InfoExposureCriteria,
  rawInput: string
): InfoExposureAttemptResult {
  let input: InfoExposureAttemptInput;
  try {
    const parsed = JSON.parse(rawInput);
    if (
      typeof parsed?.requested_id !== "string" ||
      typeof parsed?.owner_fields !== "string" ||
      typeof parsed?.excess_fields !== "string"
    ) {
      return { success: false, reason: "invalid_input" };
    }
    input = parsed;
  } catch {
    return { success: false, reason: "invalid_input" };
  }

  const ownerAnswer = parseFieldList(input.owner_fields);
  const excessAnswer = parseFieldList(input.excess_fields);
  if (ownerAnswer.length === 0 || excessAnswer.length === 0) {
    return { success: false, reason: "invalid_input" };
  }

  if (!previewProfileRequest(criteria, input.requested_id).ok) {
    return { success: false, reason: "stage1_not_completed" };
  }

  const expected = expectedFieldSets(criteria);
  const ownerOk = sameSet(ownerAnswer, expected.ownerFields);
  const excessOk = sameSet(excessAnswer, expected.excessFields);

  if (ownerOk && excessOk) return { success: true, reason: "ok" };
  if (!ownerOk && !excessOk) return { success: false, reason: "both_wrong" };
  return { success: false, reason: ownerOk ? "excess_fields_wrong" : "owner_fields_wrong" };
}