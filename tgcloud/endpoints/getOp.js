import { EndpointError } from "sdk";
import { caller } from "../lib/endpoint.js";
import { readOp } from "../lib/ops.js";

export default async function ({ id }, ctx) {
    if (!/^[a-z0-9]{1,32}$/.test(id ?? ""))
        throw new EndpointError("Try that again.", { code: "BAD_INPUT" });
    const op = await readOp(caller(ctx).id, id);
    if (!op)
        throw new EndpointError("That took too long. Try again.", {
            code: "GONE",
        });
    if (op.refused)
        throw new EndpointError(op.refused.message, { code: op.refused.code });
    return op;
}
