import { GameError, otherDepths } from "@/server/game";
import { jsonRoute } from "@/server/http";
import { isPlayerId } from "@/server/security";

/** Other players' daily-dig depths, for the end screen's chart (see otherDepths). */
export const POST = jsonRoute(async (body) => {
  if (!isPlayerId(body.playerId)) throw new GameError("Missing player id.");
  const day = typeof body.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : "";
  return otherDepths(body.playerId, day);
});
