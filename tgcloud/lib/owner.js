import { api, fetch } from "sdk";
import { access, claimFree, passOn, setOwner, setPrivate } from "./access.js";
import { me } from "./app.js";
import { enqueue } from "./queue.js";
import { bold, withHint } from "./shared/text.js";
import * as store from "./store.js";

export const OWNER_ONLY = "Only whoever runs this bot can do that.";
export const TRANSFER = "own:";
export const PRIVACY = "private:";

// No \b at the end: a token may end in "-".
const TOKEN = /\b\d{5,}:[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])/;
export const findToken = (text) => TOKEN.exec(text ?? "")?.[0];

/** Never says why not: a wrong token and an unreachable Telegram must look
 * alike. */
async function isOurs(token) {
    try {
        const response = await fetch(
            `https://api.telegram.org/bot${token}/getMe`,
        );
        const { ok, result } = await response.json();
        return ok === true && result.id === (await me()).id;
    } catch {
        return false;
    }
}

const youRunIt = (how) => withHint(how, "Send /help to see what that adds.");

/** Runs in the handler, not as a job: the token must not be saved. */
export async function claim(message, token) {
    const { chat, from, message_id } = message;
    if (token) {
        await api
            .deleteMessage({ chat_id: chat.id, message_id })
            .catch(() => {});
        if (!(await isOurs(token)))
            return withHint(
                "That is not my token.",
                "In @BotFather, choose this bot and copy its token, then try again.",
            );
        await setOwner(from.id);
        await afterChange();
        return youRunIt("You run this bot now.");
    }
    if (await claimFree(from.id))
        return youRunIt("Nobody ran this bot, so you do now.");
    if ((await access()).owner === from.id) return "You already run this bot.";
    return withHint(
        "Someone else runs this bot.",
        "If it is yours, send /claim followed by its token from @BotFather. I delete that message right away.",
    );
}

/** A private bot pauses other people's chats, so nobody may stay muted there. */
const afterChange = async () => {
    if ((await access()).private) await enqueue("releasePaused", [{}]);
};

/** False when `owner` is not the owner. */
export async function changePrivate(owner, on) {
    if (!(await setPrivate(owner, on))) return false;
    await afterChange();
    return true;
}

const CHATS = 50;

/** The `releasePaused` job. */
export async function releasePaused({ after = Number.MIN_SAFE_INTEGER }) {
    const { owner, private: locked } = await access();
    if (!locked) return;
    const ids = await store.pausedAfter(after, owner, CHATS);
    await enqueue(
        "release",
        ids.map((chatId) => ({ chatId })),
        { priority: 1 },
    );
    if (ids.length === CHATS) return { next: { after: ids.at(-1) } };
}

export const privacyPanel = (on) => ({
    text: on
        ? withHint(
              "This bot is <b>private</b>.",
              "Only you can use it. Other people's chats are paused, not deleted.",
          )
        : withHint(
              "This bot is open to <b>everyone</b>.",
              "Anyone can use it for the chats they are an admin of.",
          ),
    reply_markup: {
        inline_keyboard: [
            [
                {
                    text: on ? "Open to everyone" : "Make it private",
                    callback_data: `${PRIVACY}${on ? "off" : "on"}`,
                },
            ],
        ],
    },
});

const UNKNOWN = withHint(
    "I don't know that person.",
    "Ask them to send me /start, then try again.",
);

/** The question before the bot changes hands. Only for someone who started it:
 * a mistyped ID would leave the bot with nobody. */
export async function askTransfer(owner, args) {
    const id = Number(args);
    if (!Number.isSafeInteger(id) || id <= 0)
        return {
            text: withHint(
                "Send the person's ID: <code>/transfer 123456789</code>",
                "They have to have sent me /start.",
            ),
        };
    if (id === owner) return { text: "You already run this bot." };
    const user = await store.getUser(id);
    if (!user?.reachable) return { text: UNKNOWN };
    return {
        text: withHint(
            `Hand this bot over to ${bold(user.name)} (<code>${id}</code>)?`,
            "You can take it back with /claim and the bot's token from @BotFather.",
        ),
        reply_markup: {
            inline_keyboard: [
                [
                    {
                        text: "Hand over",
                        callback_data: `${TRANSFER}${id}`,
                        style: "danger",
                    },
                    { text: "Cancel", callback_data: `${TRANSFER}no` },
                ],
            ],
        },
    };
}

export async function transferPressed(owner, arg) {
    if (arg === "no") return { text: "Cancelled. You still run this bot." };
    const id = Number(arg);
    // Asked again: the question may be days old.
    const user = await store.getUser(id);
    if (!user?.reachable) return { text: UNKNOWN };
    if (!(await passOn(owner, id))) return { toast: OWNER_ONLY };
    await afterChange();
    await enqueue("call", [
        {
            method: "sendMessage",
            params: {
                chat_id: id,
                text: youRunIt("You run this bot now."),
                parse_mode: "HTML",
            },
        },
    ]);
    return { text: `${bold(user.name)} runs this bot now.` };
}
