import { caller, limit, served } from "../lib/endpoint.js";
import { startOp } from "../lib/ops.js";

/** Queues an op, and answers with the id to ask getOp about. */
export default async function ({ op, input = {} }, ctx) {
    // Someone asking to join is no user of a private bot, but may get in.
    const user = op === "enter" ? caller(ctx) : await served(ctx);
    await limit(user.id);
    return { op: await startOp(user.id, String(op), input ?? {}) };
}
