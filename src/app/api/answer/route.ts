import { answer, GameError } from "@/server/game";
import { jsonRoute } from "@/server/http";
import { clientIp, hashIp, isPlayerId } from "@/server/security";

/** Submit an answer (or a timeout) for a revealed prompt. */
export const POST = jsonRoute(async (body, req) => {
  if (!isPlayerId(body.playerId)) throw new GameError("Missing player id.");
  return answer({
    playerId: body.playerId,
    token: body.token,
    input: typeof body.input === "string" ? body.input : "",
    timedOut: body.timedOut === true,
    ipHash: hashIp(clientIp(req)),
  });
});
