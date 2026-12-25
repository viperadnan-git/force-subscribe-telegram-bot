import { EndpointError } from "sdk";
import { served } from "../lib/endpoint.js";
import { changePrivate, OWNER_ONLY } from "../lib/owner.js";

export default async function ({ on }, ctx) {
    const user = await served(ctx);
    if (!(await changePrivate(user.id, on === true)))
        throw new EndpointError(OWNER_ONLY, { code: "NOT_OWNER" });
    return { private: on === true };
}
