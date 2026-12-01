//revisi
export type QuizKind =
  | 'interest'
  | 'pretest'
  | 'posttest'
  | 'quiz'
  | 'pre_assessment'
  | 'post_assessment'
//hapus
export type Level = 'beginner' | 'advanced'
import type { UnrestrictedFileUploadCriteria } from "@/../utils/Quiz/A06/file-upload-evaluator";
import type { SqliLoginCriteria } from "@/../utils/Quiz/A05/Sql/sqli-evaluator";
import type { XxeLocalFileReadCriteria } from "@/../utils/Quiz/A02/xxe-evaluator";
import type { SsrfUrlImportCriteria } from "@/../utils/Quiz/A01/lab3/ssrf-url-import-evaluator";
import type { FailOpenAuthzCriteria } from "@/../utils/Quiz/A10/fail-open-evaluator";
import type { SessionFixationLoginCriteria } from "./A07/session-fixation-login-evaluator";
import type { LogInjectionCriteria } from "@/../utils/Quiz/A09/log-injection-evaluator";
import type { InfoExposureCriteria } from "./A01/lab1/info-exposure-evaluator";
import type { CsrfTransferCriteria } from "@/../utils/Quiz/A01/lab2/CRSF-transfer-evaluator";

import type { StoredXssCriteria } from "./A05/xss/xss-evaluator";

export interface QuizOption {
  id: string
  question_id: string
  option_text: string
  score_value: number
  order_index: number
}
export interface QuizQuestion {
  id: string
  quiz_id: string
  kind: QuizKind
  question_text: string
  category_id: string
  order_index: number
  quiz_options: QuizOption[]
}

export interface Category {
  id: string
  name: string
  description: string | null
  owasp_rank: string | null
  order_index: number
}

export type AnswerMap = Record<string, string>

export interface CategoryScore {
  category: Category
  score: number
  total: number
}

export interface InterestResult {
  recommendedCategory: Category | null
  categoryScores: CategoryScore[]
}

export interface KnowledgeResult {
  score: number
  total: number
}
//hapus
export type RaceConditionLabCriteria = {
  type: "race_condition_lab";
  app_name: string;
  scenario_label: string;
  default_starting_balance: number;
  default_withdrawal_amount: number;
};

export type ExerciseCriteria =
  | SqliLoginCriteria 
  | FailOpenAuthzCriteria
  | SessionFixationLoginCriteria
  | StoredXssCriteria
  | XxeLocalFileReadCriteria
  | InfoExposureCriteria  
  | CsrfTransferCriteria| LogInjectionCriteria
  | SsrfUrlImportCriteria|UnrestrictedFileUploadCriteria;