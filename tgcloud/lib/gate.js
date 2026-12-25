import { api, cache, kv } from "sdk";
import { chatUrl, isActive } from "./chats.js";
import { describe, isLostAccess } from "./errors.js";
import { checkProtected, freshen } from "./health.js";
import { memberOf, missing } from "./members.js";
import { enqueue } from "./queue.js";
import { isAdmin, isPresent } from "./shared/rights.js";
import { escapeHtml, personName } from "./shared/text.js";
import * as store from "./store.js";

export const JOINED = "joined";

// What people post. Anything else, such as "X joined the group", is Telegram's
// own notice, and so is whatever it adds next.
const CONTENT = [
    "text",
    "rich_message",
    "animation",
    "audio",
    "document",
    "live_photo",
    "paid_media",
    "photo",
    "sticker",
    "story",
    "video",
    "video_note",
    "voice",
    "widget",
    "checklist",
    "contact",
    "dice",
    "game",
    "poll",
    "venue",
    "location",
    "invoice",
    "giveaway",
];

export const isAnonymousAdmin = (message) =>
    message.sender_chat?.id === message.chat.id;

/** Whether a message has to be checked at all. */
export const isPost = (message) =>
    !!message.from &&
    CONTENT.some((key) => message[key] !== undefined) &&
    !message.is_automatic_forward &&
    !isAnonymousAdmin(message) &&
    // Posts as a channel come from a bot account too.
    (!message.from.is_bot || !!message.sender_chat) &&
    // Only its sender and the bot see it.
    message.ephemeral_message_id === undefined;

export const nameOf = ({ id, first_name, last_name, username }) => ({
    id,
    first_name,
    last_name,
    username,
});

/** What the `post` job needs of a message. */
export const slim = (message) => ({
    chatId: message.chat.id,
    messageId: message.message_id,
    threadId: message.is_topic_message ? message.message_thread_id : undefined,
    from: nameOf(message.from),
    senderChatId: message.sender_chat?.id,
});

/** Stops a post by someone who has not joined. True when it did. */
export async function check(post) {
    const chat = await store.getProtected(post.chatId);
    if (!isActive(chat)) return false;
    if (post.senderChatId) return stopChannel(post, chat);

    const userId = post.from.id;
    if (await store.isAllowed(chat.chatId, userId)) return false;
    const [absent, member] = await Promise.all([
        missing(chat, userId),
        memberOf(chat.chatId, userId),
    ]);
    // Not known is let through, like any other check that fails.
    if (!absent.length || !member || isAdmin(member)) return false;
    const links = await freshen(absent);
    if (!links.length) return false;

    return (await mayMute(chat, member))
        ? mute(post, chat, links)
        : remove(post, chat, links);
}

/** Someone another admin restricted is not ours to mute: joining would then
 * lift that admin's restriction. */
const mayMute = async (chat, { status, user }) =>
    chat.action === "mute" &&
    (status !== "restricted" || !!(await store.getMute(chat.chatId, user.id)));

/** The `arrived` job: someone came into a protected group. */
export async function greet({ chatId, from }) {
    const chat = await store.getProtected(chatId);
    if (!isActive(chat) || (await store.isAllowed(chatId, from.id))) return;
    // Back while still muted: they need the way out again, whatever is set.
    if (!chat.onJoin && !(await store.getMute(chatId, from.id))) return;
    const [absent, member] = await Promise.all([
        missing(chat, from.id),
        memberOf(chatId, from.id),
    ]);
    if (!isPresent(member) || isAdmin(member)) return;
    if (!absent.length) return void (await letPost(chatId, from.id));
    const links = await freshen(absent);
    if (!links.length) return;
    const arrival = { chatId, from };
    if (await mayMute(chat, member))
        return void (await mute(arrival, chat, links));
    await store.saveUser(from);
    // Lost on the way is fine: their first post brings it up.
    await tell(arrival, links).catch((error) => {
        if (error?.parameters?.retry_after) throw error;
        console.warn(`greeting in ${chatId}: ${describe(error)}`);
    });
}

/** A post as some other channel hides who wrote it, which would be the way
 * around the check. The group's own channels are fine. */
async function stopChannel(post, chat) {
    const { senderChatId } = post;
    if (chat.required.some((r) => r.chatId === senderChatId)) return false;
    const key = `linked:${chat.chatId}`;
    let linked = await cache.get(key);
    if (linked === null) {
        const { linked_chat_id = 0 } = await api.getChat({
            chat_id: chat.chatId,
        });
        linked = linked_chat_id;
        await cache.set(key, linked, { ttl: 3600 });
    }
    return linked !== senderChatId && deletePost(post, chat);
}

async function deletePost(post, chat) {
    try {
        await api.deleteMessage({
            chat_id: post.chatId,
            message_id: post.messageId,
        });
        return true;
    } catch (error) {
        // Already gone is what we wanted: maybe an earlier run did it.
        if (/message to delete not found/i.test(describe(error))) return true;
        if (error?.parameters?.retry_after) throw error;
        if (chat.action === "delete") await checkProtected(chat);
        return false;
    }
}

/** An album is many posts at once, and one prompt answers them all. True again
 * for the post that got it, whose job may run twice, and for every arrival. */
async function firstOf(post, ttl) {
    const key = `asked:${post.chatId}:${post.from.id}`;
    if (!post.messageId) {
        await kv.set(key, 0, { ttl });
        return true;
    }
    if (await kv.add(key, post.messageId, { ttl })) return true;
    return (await kv.get(key)) === post.messageId;
}

const mention = (user) =>
    `<a href="tg://user?id=${user.id}">${escapeHtml(personName(user))}</a>`;

export const joinButtons = (links) =>
    links.map((chat) => [
        { text: `Join ${chat.title}`, url: chatUrl(chat), style: "primary" },
    ]);

const markup = (links, data = JOINED) => ({
    inline_keyboard: [
        ...joinButtons(links),
        [{ text: "I have joined", callback_data: data, style: "success" }],
    ],
});

const them = (links) => (links.length === 1 ? "this chat" : "these chats");

const base = (post) => ({
    chat_id: post.chatId,
    message_thread_id: post.threadId,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
});

// The last private prompt someone got: Telegram's id for it.
export const promptKey = (chatId, userId) => `prompt:${chatId}:${userId}`;
const getPrompt = (chatId, userId) => kv.get(promptKey(chatId, userId));

async function remove(post, chat, links) {
    if (!(await deletePost(post, chat))) return false;
    if (!(await firstOf(post, 20))) return true;
    const { chatId, from } = post;
    await store.saveUser(from);

    try {
        await tell(post, links);
    } catch (error) {
        if (error?.parameters?.retry_after) throw error;
        // Someone commenting without being in the group cannot be shown one.
        console.warn(`private prompt in ${chatId}: ${describe(error)}`);
        const sent = await api.sendMessage({
            ...prompt(post, links),
            disable_notification: true,
        });
        await deleteLater(chatId, sent.message_id, 60);
    }
    return true;
}

const prompt = (post, links) => ({
    ...base(post),
    text: `${mention(post.from)}, join ${them(links)} to post here.`,
    reply_markup: markup(links),
});

/** Shows only them where to join, in place of the last time. */
async function tell(post, links) {
    const { chatId, from } = post;
    const before = await getPrompt(chatId, from.id);
    const sent = await api.sendMessage({
        ...prompt(post, links),
        ephemeral_message_parameters: { receiver_user_id: from.id },
    });
    await kv.set(promptKey(chatId, from.id), sent.ephemeral_message_id, {
        ttl: 86_400,
    });
    if (before !== null)
        await enqueue("call", [
            {
                method: "deleteEphemeralMessage",
                params: {
                    chat_id: chatId,
                    receiver_user_id: from.id,
                    ephemeral_message_id: before,
                },
            },
        ]);
}

export const deleteLater = (chatId, messageId, delay = 0) =>
    enqueue(
        "call",
        [
            {
                method: "deleteMessage",
                params: { chat_id: chatId, message_id: messageId },
            },
        ],
        { delay },
    );

// Telegram lifts the mute by itself then, so what is remembered of it can go
// too, and the list does not grow for ever.
const MUTE_FOR = 30 * 86_400;

async function mute(post, chat, links) {
    if (!(await firstOf(post, 60))) return true;
    const { chatId, from } = post;
    const until = Math.floor(Date.now() / 1000) + MUTE_FOR;
    await store.saveUser(from);

    // Remembered first: a mute nobody remembers is one nobody lifts.
    const old = await store.getMute(chatId, from.id);
    await store.addMute(chatId, from.id, until);
    let sent;
    let held;
    try {
        // Then the prompt, so nobody is muted without the way out. Everyone
        // sees it: a private one can go missing, and somebody muted could not
        // bring up another.
        try {
            sent = await api.sendMessage({
                ...base(post),
                text: post.messageId
                    ? `${mention(from)}, I muted you. Join ${them(links)} and you can post again.`
                    : `${mention(from)}, join ${them(links)} to post here. You are muted until then.`,
                reply_markup: markup(links),
                ...(post.messageId && {
                    reply_parameters: {
                        message_id: post.messageId,
                        allow_sending_without_reply: true,
                    },
                }),
            });
            await store.setMutePrompt(chatId, from.id, sent.message_id);
        } catch (error) {
            // Too many prompts in this chat: the mute must not wait for one.
            if (!error?.parameters?.retry_after) throw error;
            held = error;
        }
        await api.restrictChatMember({
            chat_id: chatId,
            user_id: from.id,
            permissions: { can_send_messages: false },
            until_date: until,
        });
    } catch (error) {
        // No clear refusal: it may have worked, so the job runs again.
        if (!(error?.code < 500) || error?.parameters?.retry_after) {
            if (sent) await deleteLater(chatId, sent.message_id);
            throw error;
        }
        console.warn(`mute in ${chatId}: ${describe(error)}`);
        if (!old) await store.dropMute(chatId, from.id);
        if (sent) await deleteLater(chatId, sent.message_id);
        await checkProtected(chat);
        // Muted while the prompt was held up, and now it can't be sent.
        if (!sent && old && !old.promptId) await lift(chatId, from.id);
        return false;
    }
    if (old?.promptId) await deleteLater(chatId, old.promptId);
    // They may have joined, or been let post, while this ran.
    if (
        (await store.isAllowed(chatId, from.id)) ||
        !(await missing({ ...chat, required: links }, from.id, true)).length
    )
        await lift(chatId, from.id);
    // The job runs again when Telegram allows it, and sends the prompt.
    else if (held) throw held;
    return true;
}

const EVERYTHING = Object.fromEntries(
    [
        "can_send_messages",
        "can_send_audios",
        "can_send_documents",
        "can_send_photos",
        "can_send_videos",
        "can_send_video_notes",
        "can_send_voice_notes",
        "can_send_polls",
        "can_send_other_messages",
        "can_add_web_page_previews",
        "can_react_to_messages",
        "can_edit_tag",
        "can_change_info",
        "can_invite_users",
        "can_pin_messages",
        "can_manage_topics",
    ].map((right) => [right, true]),
);

/** Lifts a mute this bot made. True if there was one. Throws while they are
 * still muted. */
export async function lift(chatId, userId) {
    if (!(await store.getMute(chatId, userId))) return false;
    try {
        await api.restrictChatMember({
            chat_id: chatId,
            user_id: userId,
            permissions: EVERYTHING,
        });
    } catch (error) {
        // Any other refusal: they are gone, or an admin now.
        if (
            isLostAccess(error) ||
            error?.parameters?.retry_after ||
            error?.code !== 400
        )
            throw error;
    }
    const mute = await store.dropMute(chatId, userId);
    if (mute?.promptId) await deleteLater(chatId, mute.promptId);
    return true;
}

/** They have joined everything: unmute them, and settle their prompt. */
export async function letPost(chatId, userId) {
    const lifted = await lift(chatId, userId);
    const prompt = await getPrompt(chatId, userId);
    if (prompt !== null) {
        await kv.delete(promptKey(chatId, userId));
        await api
            .editEphemeralMessageText({
                chat_id: chatId,
                receiver_user_id: userId,
                ephemeral_message_id: prompt,
                text: "You can post now. If I deleted your message, send it again.",
            })
            .catch(() => {});
    }
    return lifted;
}

// Unmutes in one step, at most one step a second.
const STEP = 15;

/** The `release` job: lifts every mute in a chat whose rules got looser.
 * Whoever still has a chat to join is asked again when they post. */
export async function release({ chatId, after = 0 }) {
    const ids = await store.mutedAfter(chatId, after, STEP);
    let lost = false;
    await Promise.all(
        ids.map((id) =>
            lift(chatId, id).catch((error) => {
                if (error?.parameters?.retry_after) throw error;
                lost ||= isLostAccess(error);
            }),
        ),
    );
    if (ids.length < STEP || lost) return;
    return { next: { chatId, after: ids.at(-1) }, delay: 1 };
}
