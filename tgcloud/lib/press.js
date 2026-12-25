import { api } from "sdk";
import { access } from "./access.js";
import * as broadcast from "./broadcast.js";
import { isActive, kindOf } from "./chats.js";
import { REQUESTS, requestsPressed } from "./commands.js";
import { Refusal } from "./errors.js";
import { JOINED, letPost } from "./gate.js";
import { ENTER, enter } from "./join.js";
import { memberOf, missing } from "./members.js";
import {
    changePrivate,
    OWNER_ONLY,
    PRIVACY,
    privacyPanel,
    TRANSFER,
    transferPressed,
} from "./owner.js";
import { isAdmin } from "./shared/rights.js";

import * as store from "./store.js";

const notYet = (absent) => ({
    toast: `Not yet. Join ${absent.map((chat) => chat.title).join(", ")}, then tap again.`,
    alert: true,
});

/** "I have joined" under a post that was stopped. Only ever about whoever
 * taps it, whoever the prompt was for. */
async function joined({ userId, chatId }) {
    const chat = await store.getProtected(chatId);
    if (isActive(chat)) {
        const absent = await missing(chat, userId, true);
        if (absent.length) return notYet(absent);
    }
    if (await letPost(chatId, userId)) return { toast: "You are unmuted." };
    const member = await memberOf(chatId, userId);
    if (
        member?.status === "restricted" &&
        member.can_send_messages === false &&
        !isAdmin(member)
    )
        return {
            toast: "An admin muted you, so I can't unmute you.",
            alert: true,
        };
    return { toast: "You can post here." };
}

async function entering({ userId, data }) {
    const chatId = Number(data.slice(ENTER.length));
    const absent = await enter({ chatId, userId, sure: true });
    if (!absent)
        return { toast: "That request is not open any more.", alert: true };
    if (absent.length) return notYet(absent);
    const chat = await store.getProtected(chatId);
    return { toast: `You are in the ${chat ? kindOf(chat) : "chat"}.` };
}

// What only the owner may press.
const OWNERS = {
    [broadcast.CAST]: ({ userId, messageId }, arg) =>
        broadcast.pressed(userId, arg, messageId),
    [TRANSFER]: ({ userId }, arg) => transferPressed(userId, arg),
    [PRIVACY]: async ({ userId }, arg) =>
        (await changePrivate(userId, arg === "on"))
            ? privacyPanel(arg === "on")
            : { toast: OWNER_ONLY },
};

async function outcome(press) {
    const { data, userId } = press;
    if (data === JOINED) return joined(press);
    if (data.startsWith(ENTER)) return entering(press);
    if (data.startsWith(REQUESTS))
        return requestsPressed(userId, data.slice(REQUESTS.length));
    const prefix = Object.keys(OWNERS).find((p) => data.startsWith(p));
    if (!prefix) return {};
    if ((await access()).owner !== userId)
        return { toast: OWNER_ONLY, alert: true };
    return OWNERS[prefix](press, data.slice(prefix.length));
}

/** The `press` job: does what a button says, then answers the tap. */
export async function runPress(press) {
    let result;
    try {
        result = await outcome(press);
    } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        result = { toast: error.message, alert: true };
    }
    const { toast, alert = false, text, reply_markup } = result;
    // Too late to answer is no reason to do it all again.
    await api
        .answerCallbackQuery({
            callback_query_id: press.queryId,
            text: toast?.slice(0, 200),
            show_alert: alert,
        })
        .catch(() => {});
    if (!text) return;
    const { chatId: chat_id, messageId, ephemeralId, userId } = press;
    const edit = {
        chat_id,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        reply_markup,
    };
    await (ephemeralId
        ? api.editEphemeralMessageText({
              ...edit,
              receiver_user_id: userId,
              ephemeral_message_id: ephemeralId,
          })
        : api.editMessageText({ ...edit, message_id: messageId })
    ).catch(() => {});
}
