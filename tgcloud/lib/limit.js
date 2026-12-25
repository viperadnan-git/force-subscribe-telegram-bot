import { cache } from "sdk";

/** True once a user has asked for more than `perMinute` things that end in a
 * call to Telegram, whose limits are the whole bot's. */
export async function overLimit(userId, perMinute = 60) {
    try {
        const minute = Math.floor(Date.now() / 60_000);
        const n = await cache.incr(`limit:${userId}:${minute}`, 1, {
            ttl: 120,
        });
        return n > perMinute;
    } catch (error) {
        // The counter being down must not close the bot.
        console.warn(`could not count: ${error?.message}`);
        return false;
    }
}

export const TOO_OFTEN = "That is too fast. Wait a minute, then try again.";
