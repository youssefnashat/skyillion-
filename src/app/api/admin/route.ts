import { adminCategories, adminLogin, adminRandomAnswer } from "@/server/admin";
import { GameError } from "@/server/game";
import { jsonRoute } from "@/server/http";
import { clientIp, hashIp, isPlayerId } from "@/server/security";

/** Admin test tools (see src/server/admin.ts): log in, list categories, fill a random answer. */
export const POST = jsonRoute(async (body, req) => {
  switch (body.action) {
    case "login":
      return adminLogin(body.password, hashIp(clientIp(req)));
    case "categories":
      return adminCategories(body.adminToken);
    case "random":
      if (!isPlayerId(body.playerId)) throw new GameError("Missing player id.");
      return adminRandomAnswer(body.adminToken, body.token, body.playerId, body.tiers);
    default:
      throw new GameError("Unknown admin action.");
  }
});
