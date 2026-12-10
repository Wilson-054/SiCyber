/* Tipe yang dipakai bersama oleh semua template simulasi. */

export type Outcome = "exploited" | "bypassed" | "neutralized";
export type Tag = "vulnerable" | "weak" | "secure";

export type BaseResult = { outcome: Outcome; reason: string; label?: string };
export type BasePayload = { id: string; raw: string; explains: string };
export type BaseVariant = {
  id: string;
  tag: Tag;
  label: string;
  code: string;
  explanation: string;
  results: Record<string, BaseResult | undefined>;
};

export type TourStep = { variant: string; focus?: string; stage?: string; caption: string };
export type Rule = { title: string; text: string; proof: string };

export type ShellLabels = {
  list: string;
  listHint: string;
  detail: string;
  allSafe: string;
  someBad: string;
  legendBad: string;
  legendGood: string;
  missing: string;
};

export type SimulationRow = { id: string; template: string; config: unknown };
