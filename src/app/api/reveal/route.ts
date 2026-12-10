import { GameError, reveal } from "@/server/game";
import { jsonRoute } from "@/server/http";
import { isPlayerId } from "@/server/security";

/** Called when a prompt is shown: returns a signed token so answer timing is measured on the server. */
export const POST = jsonRoute(async (body) => {
  if (!isPlayerId(body.playerId)) throw new GameError("Missing player id.");
  const promptId = Number(body.promptId);
  if (!Number.isInteger(promptId) || promptId <= 0) throw new GameError("Bad prompt id.");
  return reveal(body.playerId, promptId, body.mode === "practice" ? "practice" : body.mode === "test" ? "test" : "daily");
});
