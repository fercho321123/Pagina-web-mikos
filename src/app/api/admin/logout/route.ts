import { handle, json, assertSameOrigin } from "@/lib/http";
import { endSession } from "@/lib/auth";

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  await endSession();
  return json({ ok: true });
});
