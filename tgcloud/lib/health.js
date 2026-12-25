import { api, cache } from "sdk";
import { appButton, me, selfIn } from "./app.js";
import { chatUrl } from "./chats.js";
import { isLostAccess, isUnreachable } from "./errors.js";
import { queuePhoto } from "./photos.js";
import { pooled } from "./pool.js";
import { enqueue } from "./queue.js";
import { isAdmin, PROBLEMS, protectedProblem } from "./shared/rights.js";
import { bold, withHint } from "./shared/text.js";
import * as store from "./store.js";

// Being thrown out arrives as two updates, first the lost rights and then the
// removal, and some problems are put right within seconds. So the first one
// starts one alert, which says what is wrong by the time it is sent.
const ALERT_AFTER = 10;

const alertSoon = async (input) => {
    if (await cache.add(`alert:${input.chatId}`, 1, { ttl: ALERT_AFTER }))
        await enqueue("alert", [input], { delay: ALERT_AFTER });
};

export async function noteProtected(chatId, problem) {
    const before = await store.setProtectedProblem(chatId, problem);
    if (before === null && problem) await alertSoon({ chatId });
}

export async function noteRequired(chat, problem, link = chat.link) {
    const before = await store.saveRequired(chat.chatId, link, problem);
    if (before || !problem) return;
    // Nobody may stay muted for a chat they are no longer asked to join.
    const ids = await store.requiredBy(chat.chatId);
    await enqueue(
        "release",
        ids.map((chatId) => ({ chatId })),
    );
    await alertSoon({ chatId: chat.chatId, required: true });
}

/** The `alert` job: tells whoever set the chat up. They may never have started
 * the bot, so the app shows the same. */
export async function alertManagers({ chatId, required }) {
    const chat = await (required ? store.getRequired : store.getProtected)(
        chatId,
    );
    if (!chat?.problem) return;
    const asking = required ? await store.requiredBy(chatId) : [chatId];
    const people = new Set();
    for (const id of asking.slice(0, 20))
        for (const user of await store.managersOf(id)) people.add(user);
    const effect = required
        ? "I stopped asking people to join it until that is fixed."
        : chat.type === "channel"
          ? "I can't let people in until that is fixed."
          : "Everyone can post until that is fixed.";
    const text = withHint(
        `${bold(chat.title)} needs you. ${PROBLEMS[chat.problem]}`,
        effect,
    );
    const reply_markup = await appButton(
        "Open settings",
        required ? "" : `chat/${chatId}`,
    );
    await pooled([...people], async (userId) => {
        try {
            await api.sendMessage({
                chat_id: userId,
                text,
                parse_mode: "HTML",
                reply_markup,
            });
        } catch (error) {
            if (isUnreachable(error)) await store.setUnreachable(userId);
        }
    });
}

/** What is wrong with the bot in a protected chat now. An answer that proves
 * nothing keeps the last known one. */
export async function checkProtected(chat) {
    let problem;
    try {
        problem = protectedProblem(await selfIn(chat.chatId), chat);
    } catch (error) {
        if (!isLostAccess(error)) return chat.problem;
        problem = "removed";
    }
    await noteProtected(chat.chatId, problem);
    return problem;
}

/** Refreshes a required chat's name and link, and whether the bot can still
 * see who is in it. */
export async function checkRequired(chat) {
    try {
        const [now, self] = await Promise.all([
            api.getChat({ chat_id: chat.chatId }),
            selfIn(chat.chatId),
        ]);
        let problem = isAdmin(self) ? null : "not_admin";
        let { link } = chat;
        // Without the right, an old link can't be checked but may still work.
        if (!problem && !now.username && (self.can_invite_users || !link)) {
            link = await inviteLink(now.id, link);
            if (!link) problem = "no_link";
        }
        await store.saveChat(now);
        await noteRequired(chat, problem, link);
        await queuePhoto(now);
        return {
            ...chat,
            title: now.title,
            username: now.username ?? null,
            link,
            problem,
        };
    } catch (error) {
        if (!isLostAccess(error)) return chat;
        await noteRequired(chat, "not_admin");
        return { ...chat, problem: "not_admin" };
    }
}

/** Telegram never says when a chat changes its username, so whoever people
 * are about to be sent to is looked up again, once an hour. */
export async function freshen(required) {
    const fresh = await Promise.all(
        required.map(async (chat) =>
            (await cache.add(`fresh:${chat.chatId}`, 1, { ttl: 3600 }))
                ? checkRequired(chat)
                : chat,
        ),
    );
    return fresh.filter((chat) => !chat.problem && chatUrl(chat));
}

/** Keeps `old`, a link this bot made before, unless it was revoked. Null
 * without the right to make one. */
export async function inviteLink(chatId, old, options) {
    const wanted = { chat_id: chatId, name: "Force Subscribe", ...options };
    if (old)
        try {
            // Changes nothing, but tells whether it still works.
            const link = await api.editChatInviteLink({
                ...wanted,
                invite_link: old,
            });
            if (!link.is_revoked) return old;
        } catch (error) {
            if (error?.code !== 400) throw error;
        }
    try {
        return (await api.createChatInviteLink(wanted)).invite_link;
    } catch (error) {
        if (isLostAccess(error)) return null;
        throw error;
    }
}

/** The link to join a protected chat through. */
export const joinLinkFor = (chatId, old) =>
    inviteLink(chatId, old, { creates_join_request: true });

/** Telegram never says when an admin revokes a link. */
async function checkJoinLink({ chatId, joinLink }) {
    const link = await joinLinkFor(chatId, joinLink);
    if (link && link !== joinLink)
        await store.replaceJoinLink(chatId, joinLink, link);
}

/** Notes whether the chat made this bot its guard. Telegram sends no update
 * about that. */
export async function checkGuard(chatId, chat) {
    const { guard_bot } = chat ?? (await api.getChat({ chat_id: chatId }));
    await store.setGuard(chatId, guard_bot?.id === (await me()).id);
}

/** The `recheck` job: the bot's rights in a chat, and its name, link and
 * photo. */
export async function recheck({ chatId }) {
    const [mine, required] = await Promise.all([
        store.getProtected(chatId),
        store.getRequired(chatId),
    ]);
    if (mine)
        try {
            const chat = await api.getChat({ chat_id: chatId });
            await store.saveChat(chat);
            await queuePhoto(chat);
            await checkGuard(chatId, chat);
            const problem = await checkProtected({ ...mine, type: chat.type });
            if (mine.requests && !problem) await checkJoinLink(mine);
        } catch (error) {
            if (!isLostAccess(error)) throw error;
            await noteProtected(chatId, "removed");
        }
    if (required) await checkRequired(required);
}
