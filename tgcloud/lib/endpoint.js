import { EndpointError } from "sdk";
import { isShutOut } from "./access.js";
import { overLimit, TOO_OFTEN } from "./limit.js";

/** Whoever called, as verified by the platform. */
export function caller(ctx) {
    const user = ctx.initData?.user;
    if (!user)
        throw new EndpointError("Open this app from the bot in Telegram.", {
            code: "NO_USER",
        });
    return user;
}

/** The caller, unless the bot is private and not theirs. */
export async function served(ctx) {
    const user = caller(ctx);
    if (await isShutOut(user.id))
        throw new EndpointError("This bot is private.", { code: "PRIVATE" });
    return user;
}

export async function limit(userId) {
    if (await overLimit(userId))
        throw new EndpointError(TOO_OFTEN, { code: "RATE_LIMITED" });
}
