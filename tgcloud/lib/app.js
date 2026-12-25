import { api, cache, kv } from "sdk";

/** The bot's own id and username. */
export async function me() {
    const known = await cache.get("me");
    if (known) return known;
    const { id, username } = await api.getMe();
    await cache.set("me", { id, username }, { ttl: 86_400 });
    return { id, username };
}

/** The bot as a member of a chat. */
export const selfIn = async (chatId) =>
    api.getChatMember({ chat_id: chatId, user_id: (await me()).id });

/** Set by the webhook server; absent on Telegram Serverless. */
export const APP_URL = "app_url";

export const appUrl = async (path = "") =>
    `${(await kv.get(APP_URL)) ?? `https://app${(await me()).id}.tgcloud.ai`}/${path}`;

export const appButton = async (text = "Open settings", path = "") => ({
    inline_keyboard: [[{ text, web_app: { url: await appUrl(path) } }]],
});
