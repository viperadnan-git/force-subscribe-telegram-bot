import { api, cache } from "sdk";
import { joinable } from "./chats.js";
import { describe, isLostAccess, isNotMember } from "./errors.js";
import { noteRequired } from "./health.js";
import { isAdmin, isPresent } from "./shared/rights.js";

// Only "joined" is remembered: who is not in yet may join any moment. A
// chat_member update takes it back when they leave; the hour is for when one
// goes missing.
const JOINED = 3600;
const ADMIN = 300;
const memberKey = (chatId, userId) => `member:${chatId}:${userId}`;
const adminKey = (chatId, userId) => `admin:${chatId}:${userId}`;

export const remember = (chatId, userId) =>
    cache.set(memberKey(chatId, userId), 1, { ttl: JOINED });
export const forget = (chatId, userId) =>
    cache.delete(memberKey(chatId, userId));
export const forgetAdmin = (chatId, userId) =>
    cache.delete(adminKey(chatId, userId));

/** True if what is remembered lets them post, without asking Telegram. */
export async function knownFine(chat, userId) {
    const required = joinable(chat.required);
    const [admin, ...joined] = await cache.getMany([
        adminKey(chat.chatId, userId),
        ...required.map((r) => memberKey(r.chatId, userId)),
    ]);
    return !!admin || joined.every(Boolean);
}

/** The chats this person has not joined. One that cannot be checked is not
 * counted: a problem on our side must never silence someone.
 * `sure`: ask Telegram even about what is remembered. */
export async function missing(chat, userId, sure = false) {
    const required = joinable(chat.required);
    const known =
        sure || !required.length
            ? []
            : await cache.getMany(
                  required.map((r) => memberKey(r.chatId, userId)),
              );
    const out = await Promise.all(
        required.map((r, i) => (known[i] ? false : isOut(r, userId))),
    );
    return required.filter((_, i) => out[i]);
}

async function isOut(required, userId) {
    try {
        const member = await api.getChatMember({
            chat_id: required.chatId,
            user_id: userId,
        });
        if (!isPresent(member)) return true;
        await remember(required.chatId, userId);
        return false;
    } catch (error) {
        if (isNotMember(error)) return true;
        if (error?.parameters?.retry_after) throw error;
        if (isLostAccess(error)) await noteRequired(required, "not_admin");
        else console.warn(`check ${required.chatId}: ${describe(error)}`);
        return false;
    }
}

/** Someone as a member of a protected chat, or null when that is not known. */
export async function memberOf(chatId, userId) {
    try {
        const member = await api.getChatMember({
            chat_id: chatId,
            user_id: userId,
        });
        if (isAdmin(member))
            await cache.set(adminKey(chatId, userId), 1, { ttl: ADMIN });
        return member;
    } catch (error) {
        // Commenting on a channel post takes no joining of the group.
        if (isNotMember(error)) return { status: "left" };
        if (error?.parameters?.retry_after) throw error;
        return null;
    }
}
