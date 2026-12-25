import { api, kv } from "sdk";
import { isLostAccess } from "./errors.js";

// Telegram's own chat list, opened from the app. What was tapped arrives here
// as a `chat_shared` message, never at the app, which then reads it back.

const REQUEST = {
    protect: { channel: 1, group: 2 },
    require: { channel: 3, group: 4 },
};

// Telegram makes the bot an admin with these.
const rights = (extra) => ({
    is_anonymous: false,
    can_manage_chat: true,
    can_delete_messages: false,
    can_manage_video_chats: false,
    can_restrict_members: false,
    can_promote_members: false,
    can_change_info: false,
    can_invite_users: true,
    can_post_stories: false,
    can_edit_stories: false,
    can_delete_stories: false,
    ...extra,
});

const button = (role, channel) => {
    const needs = rights(
        role === "protect" && !channel
            ? { can_delete_messages: true, can_restrict_members: true }
            : {},
    );
    return {
        text: channel ? "Channel" : "Group",
        request_chat: {
            request_id: REQUEST[role][channel ? "channel" : "group"],
            chat_is_channel: channel,
            request_title: true,
            bot_administrator_rights: needs,
            // Telegram wants the person to have at least the bot's.
            user_administrator_rights: needs,
        },
    };
};

const key = (userId) => `pick:${userId}`;
export const readPick = (userId) => kv.get(key(userId), { consistent: true });

/** The buttons for the app to open the list with. */
export async function prepare(userId, { role }) {
    // So the app can tell the next tap from the last one.
    await kv.delete(key(userId));
    const [channel, group] = await Promise.all(
        [true, false].map((isChannel) =>
            api.savePreparedKeyboardButton({
                user_id: userId,
                button: button(role, isChannel),
            }),
        ),
    );
    return { channel: channel.id, group: group.id };
}

/** The `shared` job. */
export async function handleShared({ userId, chatId, title = "that chat" }) {
    let error;
    try {
        await api.getChat({ chat_id: chatId });
    } catch (e) {
        if (!isLostAccess(e)) throw e;
        error = `I can't use ${title}. Add me there as an admin, then choose it again.`;
    }
    await kv.set(key(userId), { chatId, title, error }, { ttl: 600 });
}
