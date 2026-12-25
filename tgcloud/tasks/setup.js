import { api, kv } from "sdk";
import { appUrl } from "../lib/app.js";
import { GROUP_COMMANDS, PRIVATE_COMMANDS } from "../lib/commands.js";
import { ABOUT, SHORT } from "../lib/shared/about.js";

/** The bot's public face, after a deploy or when the webhook server starts.
 * Remembers what it applied, because these methods are rate limited. */
export default async function () {
    const url = await appUrl();
    const calls = [
        [
            "setMyCommands",
            {
                commands: PRIVATE_COMMANDS,
                scope: { type: "all_private_chats" },
            },
        ],
        [
            "setMyCommands",
            {
                commands: GROUP_COMMANDS,
                scope: { type: "all_chat_administrators" },
            },
        ],
        [
            "setChatMenuButton",
            {
                menu_button: {
                    type: "web_app",
                    text: "Settings",
                    web_app: { url },
                },
            },
        ],
        ["setMyShortDescription", { short_description: SHORT }],
        ["setMyDescription", { description: ABOUT }],
        // Lets a chat choose this bot to answer its join requests.
        [
            "setMySettings",
            { can_join_groups: true, supports_join_request_queries: true },
        ],
    ];
    const wanted = JSON.stringify(calls);
    // The menu button tells whether the bot ran somewhere else meanwhile.
    const menu = await api.getChatMenuButton({});
    if (menu.web_app?.url === url && (await kv.get("profile")) === wanted)
        return { applied: false };
    await Promise.all(calls.map(([method, params]) => api[method](params)));
    await kv.set("profile", wanted);
    return { applied: true };
}
