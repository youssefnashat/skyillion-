import "server-only";
import { GameError } from "./game";

/** Wrap a JSON POST handler: parse the body, map GameError to its status, hide other errors. */
export function jsonRoute(handler: (body: Record<string, unknown>, req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Bad JSON" }, { status: 400 });
    }
    try {
      return Response.json(await handler(body, req));
    } catch (e) {
      if (e instanceof GameError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Something went wrong." }, { status: 500 });
    }
  };
}
