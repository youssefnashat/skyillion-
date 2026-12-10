import { GameError, preview } from "@/server/game";
import { jsonRoute } from "@/server/http";
import { isPlayerId } from "@/server/security";

/** What the typed text would be read as, for the live "Matches: …" line. */
export const POST = jsonRoute(async (body) => {
  if (!isPlayerId(body.playerId)) throw new GameError("Missing player id.");
  return preview({ playerId: body.playerId, token: body.token, input: typeof body.input === "string" ? body.input : "" });
});
