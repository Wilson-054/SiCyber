export type SqliLoginCriteria = {
  type: "sqli_login_bypass";
  table_name: string;
  valid_username: string;
  valid_password: string;
  query_template: string;
};

export type SqliAttemptResult = {
  success: boolean;
  builtQuery: string;
  reason: "exact_credentials" | "tautology_bypass" | "comment_bypass" | "no_match";
};
function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

const TAUTOLOGY = /'\s*or\s+'?(\w+)'?\s*=\s*'?\1(?!\w)/i;

const COMMENT_AFTER_QUOTE = /^(.*?)'\s*(--|#|\/\*)/;

export function evaluateSqliLoginAttempt(
  criteria: SqliLoginCriteria,
  username: string,
  password: string
): SqliAttemptResult {
  const builtQuery = fillTemplate(criteria.query_template, {
    table: criteria.table_name,
    username,
    password,
  });

  let reason: SqliAttemptResult["reason"] = "no_match";

  if (username === criteria.valid_username && password === criteria.valid_password) {
    reason = "exact_credentials";
  } else if (TAUTOLOGY.test(username) || TAUTOLOGY.test(password)) {
    reason = "tautology_bypass";
  } else {
    const m = username.match(COMMENT_AFTER_QUOTE);
    if (m && m[1].trim() === criteria.valid_username) {
      reason = "comment_bypass";
    }
  }

  return { success: reason !== "no_match", builtQuery, reason };
}