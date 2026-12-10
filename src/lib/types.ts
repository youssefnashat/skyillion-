/** Shapes shared by the API routes and the client. */
import type { TierId } from "@/config/game";

/** "test": an admin's dig from one prompt category; never counts (see src/server/admin.ts). */
export type Mode = "daily" | "practice" | "test";

export interface PromptView {
  id: number;
  text: string;
  /** Shown under the prompt, e.g. what a SkyBlock mob type means. */
  hint: string | null;
  answerCount: number;
}

export interface StartResponse {
  mode: Mode;
  /** Test digs: the category's label. */
  category?: string;
  day: string;
  prompts: PromptView[];
  localMode: boolean;
}

/** A real Minecraft icon: a head skin (drawn as a 3D head) or an item/block texture under /mc/ (see scripts/fetch-icons.ts). */
export type McIconSpec = { skin: string } | { tex: string; tint?: string; overlay?: string };

export interface AnswerView {
  id: string;
  name: string;
  kind: string;
  rarity: string | null;
  type: string | null;
  icon: McIconSpec | null;
  tooltip: string[];
  tier: TierId;
  pct: number;
  points: number;
}

export type ResultKind = "correct" | "wrong_prompt" | "ambiguous" | "unknown" | "timeout" | "empty";

export interface AnswerResponse {
  result: ResultKind;
  input: string;
  /** "read 'hyperon' as Hyperion" */
  corrected?: { from: string; to: string; via: "alias" | "typo" | "partial" };
  answer?: AnswerView;
  message: string;
  points: number;
  blocks: number;
  /** Whether this pick counted toward popularity (first time today, human speed). */
  counted: boolean;
  /** false: a wrong guess, keep guessing (the timer keeps running). true: the prompt is over. */
  final: boolean;
  /** Only sent once the prompt is over, so a wrong guess can't reveal the answers. */
  summary?: { answerCount: number; topAnswers: AnswerView[]; deepCuts: AnswerView[] };
}

export interface RevealResponse {
  token: string;
  /** Server time the prompt was revealed, ms. */
  revealedAt: number;
}

/** The live "Matches: …" line: what the typed text would be read as (right for this prompt or not). */
export interface PreviewResponse {
  match: { name: string; rarity: string | null; kind: string } | null;
}
