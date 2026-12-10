/** Shapes shared by the API routes and the client. */
import type { TierId } from "@/config/game";

export type Mode = "daily" | "practice";

export interface PromptView {
  id: number;
  text: string;
  answerCount: number;
}

export interface StartResponse {
  mode: Mode;
  day: string;
  prompts: PromptView[];
  localMode: boolean;
}

export interface AnswerView {
  id: string;
  name: string;
  kind: string;
  rarity: string | null;
  type: string | null;
  icon: { itemid: string | null; damage: number; skull_texture: string | null } | null;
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
