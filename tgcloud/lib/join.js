import { api, kv } from "sdk";
import { appUrl } from "./app.js";
import { chatUrl, isActive, kindOf } from "./chats.js";
import { describe, isLostAccess } from "./errors.js";
import { joinButtons, letPost, promptKey } from "./gate.js";
import { freshen, noteProtected } from "./health.js";
import { missing } from "./members.js";
import { pooled } from "./pool.js";
import { enqueue } from "./queue.js";
import { isPresent } from "./shared/rights.js";
import { bold } from "./shared/text.js";
import * as store from "./store.js";

export const ENTER = "enter:";

// Someone waiting to be let in: `{ queryId?, messageId?, done? }`. Gone after
// a week, when their request is an admin's to answer.
const KEEP = 7 * 86_400;
const key = (chatId, userId) => `join:${chatId}:${userId}`;
export const getWaiting = (chatId, userId) => kv.get(key(chatId, userId));
const setWaiting = (chatId, userId, value) =>
    kv.set(key(chatId, userId), value, { ttl: KEEP });

/** Only where it is switched on: others may review requests by hand. */
const handles = (chat) => isActive(chat) && chat.requests;

const answer = (queryId, result) =>
    api.answerChatJoinRequestQuery({
        chat_join_request_query_id: queryId,
        result,
    });

/** The `request` job. `queryId` is there when the chat made this bot the one
 * that answers its requests; Telegram then wants to hear within seconds. */
export async function handleRequest({ chatId, from, dm, queryId }) {
    const chat = await store.getProtected(chatId);
    if (!handles(chat)) {
        if (queryId) await answer(queryId, "queue");
        return;
    }
    await store.saveUser(from);
    const absent = await missing(chat, from.id);
    // The page opens first and looks the links up itself: no time for it here.
    if (absent.length && queryId) {
        await setWaiting(chatId, from.id, { queryId });
        await api.sendChatJoinRequestWebApp({
            chat_join_request_query_id: queryId,
            web_app_url: await appUrl(`join/${chatId}`),
        });
        return;
    }
    const links = await freshen(absent);
    if (!links.length) {
        await setWaiting(chatId, from.id, { queryId });
        await enter({ chatId, userId: from.id });
        return;
    }

    const before = await getWaiting(chatId, from.id);
    if (before?.messageId)
        await api
            .deleteMessage({ chat_id: dm, message_id: before.messageId })
            .catch(() => {});
    await setWaiting(chatId, from.id, {});
    try {
        // Telegram lets a bot write first to someone asking to join.
        const sent = await api.sendMessage({
            chat_id: dm,
            text: `To get into ${bold(chat.title)}, join ${links.length === 1 ? "this chat" : "these chats"} first. I let you in as soon as you have.`,
            parse_mode: "HTML",
            reply_markup: {
                inline_keyboard: [
                    ...joinButtons(links),
                    [
                        {
                            text: "I have joined",
                            callback_data: `${ENTER}${chatId}`,
                            style: "success",
                        },
                    ],
                ],
            },
        });
        await setWaiting(chatId, from.id, { messageId: sent.message_id, dm });
    } catch (error) {
        if (error?.parameters?.retry_after) throw error;
        // They blocked the bot: joining still lets them in.
        console.warn(`join prompt: ${describe(error)}`);
    }
}

/** For someone who is in, the link just opens the chat. */
export const openUrl = (chat) =>
    chatUrl({ username: chat.username, link: chat.joinLink });

/** Lets in someone who is waiting, once they have joined. Returns the chats
 * they still miss, or null when nobody is waiting. `sure`: ask Telegram even
 * about what is remembered. Safe to run twice. */
export async function enter({ chatId, userId, sure = false }) {
    const waiting = await getWaiting(chatId, userId);
    if (!waiting) return null;
    if (waiting.done) return [];
    const chat = await store.getProtected(chatId);
    if (!handles(chat)) return null;
    const absent = await missing(chat, userId, sure);
    if (absent.length) return absent;

    try {
        if (waiting.queryId) await answer(waiting.queryId, "approve");
        else
            await api.approveChatJoinRequest({
                chat_id: chatId,
                user_id: userId,
            });
    } catch (error) {
        if (isLostAccess(error)) await noteProtected(chatId, "no_invite");
        if (error?.code !== 400) throw error;
        // Another run or an admin was quicker, or the query ran out: then the
        // request itself may still be open.
        if (!(await getInAnyway(chatId, userId, !!waiting.queryId))) {
            await kv.delete(key(chatId, userId));
            return null;
        }
    }
    // Kept, so the page they come back to can say they are in.
    await setWaiting(chatId, userId, { done: true });
    if (waiting.messageId) {
        const url = openUrl(chat);
        const open = [
            { text: `Open the ${kindOf(chat)}`, url, style: "primary" },
        ];
        await api
            .editMessageText({
                chat_id: waiting.dm,
                message_id: waiting.messageId,
                text: `You are in ${bold(chat.title)}.`,
                parse_mode: "HTML",
                reply_markup: { inline_keyboard: url ? [open] : [] },
            })
            .catch(() => {});
    }
    return [];
}

async function getInAnyway(chatId, userId, tryRequest) {
    const who = { chat_id: chatId, user_id: userId };
    if (tryRequest)
        try {
            await api.approveChatJoinRequest(who);
            return true;
        } catch {}
    try {
        return isPresent(await api.getChatMember(who));
    } catch {
        return false;
    }
}

/** The protected chats where this person waits for something and that ask for
 * `requiredId`. Database and kv only, so a handler can ask. */
export async function waitingFor(requiredId, userId) {
    const ids = await store.requiredBy(requiredId);
    if (!ids.length) return [];
    const [muted, prompts, waiting] = await Promise.all([
        store.mutedIn(userId, ids),
        getAll(ids.map((id) => promptKey(id, userId))),
        getAll(ids.map((id) => key(id, userId))),
    ]);
    return ids.filter(
        (id, i) =>
            muted.includes(id) ||
            prompts[i] !== null ||
            (waiting[i] && !waiting[i].done),
    );
}

/** kv.getMany takes 100 keys at most. */
async function getAll(keys) {
    const parts = [];
    for (let i = 0; i < keys.length; i += 100)
        parts.push(kv.getMany(keys.slice(i, i + 100)));
    return (await Promise.all(parts)).flat();
}

/** The `joined` job: someone just joined a required chat. Finishes what waited
 * for that, without a tap. */
export async function finishWaiting({ chatId, userId }) {
    await pooled(await waitingFor(chatId, userId), async (id) => {
        try {
            await finish({ chatId: id, userId });
        } catch (error) {
            // On its own, so one chat that fails is tried again by itself.
            console.warn(`finishing in ${id}: ${describe(error)}`);
            await enqueue("finish", [{ chatId: id, userId }], {
                delay: error?.parameters?.retry_after ?? 5,
            });
        }
    });
}

/** The `finish` job: one chat of `finishWaiting`, again. */
export async function finish({ chatId, userId }) {
    const chat = await store.getProtected(chatId);
    if (!isActive(chat) || !(await missing(chat, userId)).length)
        await letPost(chatId, userId);
    await enter({ chatId, userId });
}
