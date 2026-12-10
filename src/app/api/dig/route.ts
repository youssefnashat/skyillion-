import { GameError, startDig } from "@/server/game";
import { jsonRoute } from "@/server/http";
import { isPlayerId } from "@/server/security";

/** Start a dig: returns today's prompts (daily) or random approved prompts (practice). */
export const POST = jsonRoute(async (body) => {
  if (!isPlayerId(body.playerId)) throw new GameError("Missing player id.");
  const mode = body.mode === "practice" ? "practice" : body.mode === "test" ? "test" : "daily";
  return startDig(body.playerId, mode, { family: body.family, adminToken: body.adminToken });
});
