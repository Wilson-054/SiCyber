"use server";

import { createClient } from "@/../utils/supabase/server";
import { recordAttempt, type ProgressCounters } from "@/../utils/Quiz/exercise-progress";
import type { ExerciseCriteria } from "@/../utils/Quiz/types";
import { evaluateIdorProfileAttempt } from "@/../utils/Quiz/A01/lab1/idor-profile-evaluator";
import { evaluateCsrfTransferAttempt } from "@/../utils/Quiz/A01/lab2/CRSF-transfer-evaluator";
import { evaluateSsrfUrlImportAttempt } from "@/../utils/Quiz/A01/lab3/ssrf-url-import-evaluator";
import { evaluateXxeAttempt } from "@/../utils/Quiz/A02/xxe-evaluator";
import {
  evaluateSqliLoginAttempt,
  evaluateSqliSearchUnion,
  evaluateSqliIdFilter,
} from "@/../utils/Quiz/A05/Sql/sqli-evaluator";
import { evaluateStoredXssAttempt } from "@/../utils/Quiz/A05/xss/xss-evaluator";
import { evaluateFileUploadAttempt } from "@/../utils/Quiz/A06/file-upload-evaluator";
import { evaluateSessionFixationLoginAttempt } from "@/../utils/Quiz/A07/session-fixation-login-evaluator";
import { evaluateLogInjectionAttempt } from "@/../utils/Quiz/A09/log-injection-evaluator";
import { evaluateFailOpenAttempt } from "@/../utils/Quiz/A10/fail-open-evaluator";

const MAX_INPUT_LENGTH = 4000;

function asString(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_INPUT_LENGTH) : "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

type CriteriaType = ExerciseCriteria["type"];
type CriteriaOf<T extends CriteriaType> = Extract<ExerciseCriteria, { type: T }>;
type Evaluator<T extends CriteriaType> = (
  criteria: CriteriaOf<T>,
  input: unknown
) => { success: boolean };

const EVALUATORS = {
  // Input berupa satu string
  idor_profile_access: (c, input) => evaluateIdorProfileAttempt(c, asString(input)),
  csrf_fund_transfer: (c, input) => evaluateCsrfTransferAttempt(c, asString(input)),
  ssrf_url_import_simulation: (c, input) => evaluateSsrfUrlImportAttempt(c, asString(input)),
  xxe_local_file_read: (c, input) => evaluateXxeAttempt(c, asString(input)),
  stored_xss_comment_injection: (c, input) => evaluateStoredXssAttempt(c, asString(input)),
  unrestricted_file_upload_simulation: (c, input) => evaluateFileUploadAttempt(c, asString(input)),
  log_injection_forge_entry: (c, input) => evaluateLogInjectionAttempt(c, asString(input)),
  fail_open_authz_bypass: (c, input) => evaluateFailOpenAttempt(c, asString(input)),
  sqli_search_union: (c, input) => evaluateSqliSearchUnion(c, asString(input)),
  sqli_id_filter: (c, input) => evaluateSqliIdFilter(c, asString(input)),

  // Input berupa object
  sqli_login_bypass: (c, input) => {
    const i = asRecord(input);
    return evaluateSqliLoginAttempt(c, asString(i.username), asString(i.password));
  },
  session_fixation_login: (c, input) => {
    const i = asRecord(input);
    return evaluateSessionFixationLoginAttempt(c, {
      capturedCookieName: asString(i.capturedCookieName),
      capturedCookieValue: asString(i.capturedCookieValue),
      plantedLinkInput: asString(i.plantedLinkInput),
      finalCookieName: asString(i.finalCookieName),
      finalCookieValue: asString(i.finalCookieValue),
    });
  },
} satisfies { [T in CriteriaType]: Evaluator<T> };

/**
 * Hasil evaluator + counters. Beri tipe lab-nya supaya hasilnya presisi:
 *   AttemptResult<"idor_profile_access">
 */
export type AttemptResult<T extends CriteriaType = CriteriaType> = ReturnType<
  (typeof EVALUATORS)[T]
> & { counters: ProgressCounters | null };

function isCriteriaType(type: unknown): type is CriteriaType {
  return typeof type === "string" && Object.hasOwn(EVALUATORS, type);
}

/**
 * `T` hanya petunjuk tipe untuk pemanggil (mis. submitAttempt<"idor_profile_access">);
 * yang menentukan evaluator di runtime tetap `success_criteria.type` dari DB.
 */
export async function submitAttempt<T extends CriteriaType = CriteriaType>(
  categoryId: string,
  exerciseId: string,
  input: unknown
): Promise<AttemptResult<T>> {
  if (typeof categoryId !== "string" || typeof exerciseId !== "string") {
    throw new Error("Permintaan tidak valid.");
  }

  const supabase = await createClient();

  const { data: exercise, error } = await supabase
    .from("exercises")
    .select("success_criteria")
    .eq("id", exerciseId)
    .eq("category_id", categoryId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!exercise) throw new Error("Latihan tidak ditemukan.");

  const criteria = exercise.success_criteria as { type?: unknown } | null;
  if (!isCriteriaType(criteria?.type)) {
    throw new Error("Tipe latihan belum didukung.");
  }

  const evaluate = EVALUATORS[criteria.type] as unknown as (
    criteria: unknown,
    input: unknown
  ) => { success: boolean };

  const evalResult = evaluate(criteria, input);
  const counters = await recordAttempt(categoryId, exerciseId, evalResult.success);
  return { ...evalResult, counters } as AttemptResult<T>;
}