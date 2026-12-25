import { served } from "../lib/endpoint.js";
import { readPick } from "../lib/picker.js";

/** The chat tapped in Telegram's own list, once the bot has heard of it. */
export default async function (_input, ctx) {
    return { pick: await readPick((await served(ctx)).id) };
}
