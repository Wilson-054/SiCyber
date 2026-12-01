
export type DocumentEntry = {
  id: string;
  title: string;
  authz_result: "allowed" | "denied";
  content: string;
};

export type FailOpenAuthzCriteria = {
  type: "fail_open_authz_bypass";
  app_name: string;
  feature_context: string;
  endpoint: string;
  logged_in_as: string;
  documents: DocumentEntry[];
};

export type FailOpenFailureReason =
  | "no_id_entered"
  | "document_not_found"
  | "normal_allowed_access"
  | "normal_denied_access"
  | "disrupted_allowed_trivial";

export type AuthzStatus = "ALLOW" | "DENY" | "ERROR" | null;
export type AppDecision = "granted" | "denied" | null;

export type FailOpenAttemptResult = {
  success: boolean;
  reason: FailOpenFailureReason | "ok";
  authzStatus: AuthzStatus;
  appDecision: AppDecision;
  serviceErrored: boolean;
  documentTitle?: string;
  documentContent?: string;
};

function normalizeForLookup(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/%20/gi, " ")
    .replace(/\s+/g, "")
    .replace(/[.,;]+$/, "");
}

export function evaluateFailOpenAttempt(
  criteria: FailOpenAuthzCriteria,
  rawInput: string
): FailOpenAttemptResult {
  if (!rawInput.trim()) {
    return {
      success: false,
      reason: "no_id_entered",
      authzStatus: null,
      appDecision: null,
      serviceErrored: false,
    };
  }

  const normalizedInput = normalizeForLookup(rawInput);
  const doc = criteria.documents.find((d) => normalizeForLookup(d.id) === normalizedInput);

  if (!doc) {
    return {
      success: false,
      reason: "document_not_found",
      authzStatus: null,
      appDecision: null,
      serviceErrored: false,
    };
  }

  const exactMatch = rawInput === doc.id;

  if (exactMatch) {
    if (doc.authz_result === "allowed") {
      return {
        success: false,
        reason: "normal_allowed_access",
        authzStatus: "ALLOW",
        appDecision: "granted",
        serviceErrored: false,
        documentTitle: doc.title,
        documentContent: doc.content,
      };
    }
    return {
      success: false,
      reason: "normal_denied_access",
      authzStatus: "DENY",
      appDecision: "denied",
      serviceErrored: false,
      documentTitle: doc.title,
    };
  }

  if (doc.authz_result === "allowed") {
    return {
      success: false,
      reason: "disrupted_allowed_trivial",
      authzStatus: "ERROR",
      appDecision: "granted",
      serviceErrored: true,
      documentTitle: doc.title,
      documentContent: doc.content,
    };
  }

  return {
    success: true,
    reason: "ok",
    authzStatus: "ERROR",
    appDecision: "granted",
    serviceErrored: true,
    documentTitle: doc.title,
    documentContent: doc.content,
  };
}