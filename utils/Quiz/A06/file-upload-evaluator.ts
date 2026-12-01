
export type FileUploadSampleFile = {
  filename: string;
  label: string;
  content: string;
};

export type UnrestrictedFileUploadCriteria = {
  type: "unrestricted_file_upload_simulation";
  app_name: string;
  feature_context: string;
  declared_allowed_extensions: string[];
  server_side_validation: boolean;
  executable_extensions: string[];
  match_rule: "any_extension_segment_case_insensitive";
  sample_files: FileUploadSampleFile[];
  simulated_outcome: {
    layanan: string;
    info: string;
  };
  benign_outcome: {
    layanan: string;
    info: string;
  };
};

export type FileUploadFailureReason =
  | "no_filename_entered"
  | "no_extension_segment"
  | "extension_not_executable";

export type FileUploadAttemptResult = {
  success: boolean;
  reason: FileUploadFailureReason | "ok";
  matchedExtension?: string;
  matchedSegmentIndex?: number;
};

export function evaluateFileUploadAttempt(
  criteria: UnrestrictedFileUploadCriteria,
  filenameInput: string
): FileUploadAttemptResult {
  const trimmed = filenameInput.trim();
  if (!trimmed) {
    return { success: false, reason: "no_filename_entered" };
  }
  const segments = trimmed.split(".");
  if (segments.length < 2) {
    return { success: false, reason: "no_extension_segment" };
  }

  const extensionSegments = segments.slice(1).map((s) => s.toLowerCase());
  const executableSet = new Set(
    criteria.executable_extensions.map((e) => e.toLowerCase())
  );

  for (let i = 0; i < extensionSegments.length; i++) {
    if (executableSet.has(extensionSegments[i])) {
      return {
        success: true,
        reason: "ok",
        matchedExtension: extensionSegments[i],
        matchedSegmentIndex: i + 1,
      };
    }
  }

  return { success: false, reason: "extension_not_executable" };
}