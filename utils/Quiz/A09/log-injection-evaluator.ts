
export type LogInjectionCriteria = {
  type: "log_injection_forge_entry";
  app_name: string;
  feature_context: string;
  endpoint: string;
  log_line_template: string;
  log_levels: string[];
  log_format_regex: string;
  sample_timestamp: string;
};

export type LogInjectionFailureReason =
  | "no_input_entered"
  | "no_newline_used"
  | "forged_entry_format_mismatch";

export type LogInjectionAttemptResult = {
  success: boolean;
  reason: LogInjectionFailureReason | "ok";

  renderedLines?: string[];
  matchedLineIndex?: number;
};

export function evaluateLogInjectionAttempt(
  criteria: LogInjectionCriteria,
  usernameInput: string
): LogInjectionAttemptResult {
  if (!usernameInput.trim()) {
    return { success: false, reason: "no_input_entered" };
  }

  const hasNewline = /\r|\n/.test(usernameInput);
  if (!hasNewline) {
    return { success: false, reason: "no_newline_used" };
  }

  const lines = usernameInput.split(/\r\n|\r|\n/);
  const firstLineUsername = lines[0];
  const forgedLines = lines.slice(1);

  const firstRenderedLine = criteria.log_line_template
    .replace("{timestamp}", criteria.sample_timestamp)
    .replace("{username}", firstLineUsername);
  const renderedLines = [firstRenderedLine, ...forgedLines];
  const formatRegex = new RegExp(criteria.log_format_regex, "i");
  const matchedIndex = forgedLines.findIndex((line) => formatRegex.test(line.trim()));

  if (matchedIndex === -1) {
    return { success: false, reason: "forged_entry_format_mismatch", renderedLines };
  }

  return {
    success: true,
    reason: "ok",
    renderedLines,
    matchedLineIndex: matchedIndex + 1, // +1 karena index 0 di renderedLines adalah baris pertama
  };
}