import { api } from "sdk";
import { access, isShutOut } from "./access.js";
import { appButton } from "./app.js";
import * as broadcast from "./broadcast.js";
import { kindOf } from "./chats.js";
import { Refusal } from "./errors.js";
import * as manage from "./manage.js";
import { askTransfer, OWNER_ONLY, privacyPanel } from "./owner.js";
import { ABOUT, NAME } from "./shared/about.js";
import { FSUB } from "./shared/fsub.js";
import { PROBLEMS } from "./shared/rights.js";
import { bold, escapeHtml, plural, withHint } from "./shared/text.js";
import * as store from "./store.js";

export const REQUESTS = "requests:";

export const PRIVATE_COMMANDS = [
    { command: "settings", description: "Open the settings" },
    { command: "fsub", description: "Change a chat without the app" },
    { command: "help", description: "What I can do" },
];
export const GROUP_COMMANDS = [
    {
        command: "fsub",
        description: "What people have to join here",
        is_ephemeral: true,
    },
];

/** `{ name, args }`, or null for what is not a command to this bot. */
export function parseCommand(text, username) {
    const hit = /^\/([a-z_]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/i.exec(text ?? "");
    if (!hit) return null;
    if (hit[2] && hit[2].toLowerCase() !== username.toLowerCase()) return null;
    return { name: hit[1].toLowerCase(), args: (hit[3] ?? "").trim() };
}

const FSUB_HELP = (chat = "") =>
    FSUB.map(
        ([args, what, or]) =>
            `<code>${["/fsub", chat, args].filter(Boolean).join(" ")}</code> ${what}${or ? `, or <code>${or}</code>` : ""}`,
    ).join("\n");

function describeChat(chat) {
    const kind = kindOf(chat);
    const lines = [
        bold(chat.title),
        !chat.enabled
            ? "Switched off."
            : chat.paused
              ? "Paused, because this bot is private."
              : "",
        chat.problem ? PROBLEMS[chat.problem] : "",
        chat.required.length
            ? `People have to join ${chat.required.map((r) => bold(r.title)).join(", ")}.`
            : "People do not have to join anything yet.",
        kind === "group"
            ? chat.action === "mute"
                ? `Whoever has not joined is muted. ${plural(chat.muted, "person", "people")} muted now.`
                : "Posts by people who have not joined are deleted."
            : "",
        kind === "group" && chat.onJoin
            ? "I check people as soon as they join."
            : "",
        chat.requests
            ? "I approve join requests once people have joined."
            : "I leave join requests to the admins.",
        chat.requests && chat.joinLink
            ? `Link to share: ${escapeHtml(chat.joinLink)}`
            : "",
    ];
    return lines.filter(Boolean).join("\n");
}

/** The question before join requests are switched. */
const askRequests = (chat, on) => ({
    text: on
        ? withHint(
              `Approve join requests in ${bold(chat.title)}?`,
              "Whoever uses my link gets in by themselves once they have joined your chats. Until then their request waits.",
          )
        : withHint(
              `Stop approving join requests in ${bold(chat.title)}?`,
              "New requests wait for an admin. My link stays the same if you switch it on again.",
          ),
    reply_markup: {
        inline_keyboard: [
            [
                {
                    text: on ? "Approve requests" : "Stop approving",
                    callback_data: `${REQUESTS}${on ? "on" : "off"}:${chat.chatId}`,
                },
                { text: "Cancel", callback_data: `${REQUESTS}no:` },
            ],
        ],
    },
});

/** The answer to that. Checks the admin again: anyone can tap a button. */
export async function requestsPressed(userId, arg) {
    const [choice, id] = arg.split(":");
    if (choice === "no") return { text: "Cancelled. Nothing changed." };
    const chatId = Number(id);
    const { chat } = await manage.look(userId, { chatId });
    const saved = await manage.save(userId, {
        chatId,
        version: chat.version,
        patch: { requests: choice === "on" },
    });
    return { text: describeChat(saved.chat) };
}

const personOf = (word, reply) => {
    const id = word ? Number(word) : reply;
    if (!Number.isSafeInteger(id) || id <= 0)
        throw new Refusal(
            "Reply to one of their messages, or give me their numeric ID.",
            "BAD_INPUT",
        );
    return id;
};

const WORDS = [
    "add",
    "remove",
    "on",
    "off",
    "delete",
    "mute",
    "arrivals",
    "requests",
    "allow",
    "disallow",
    "unmute",
];

/** /fsub, for a chat that is known by now. */
async function fsub({ userId, chatId, args, reply, inGroup }) {
    const [first = "", rest = ""] = args.split(/\s+/, 2);
    const word = first.toLowerCase();
    if (word && !WORDS.includes(word))
        return { text: FSUB_HELP(inGroup ? "" : "@chat") };
    // The first /fsub in a chat is what sets it up.
    if (!(await store.getProtected(chatId)))
        await manage.add(userId, { chatId });
    const save = async (patch) => {
        const { chat } = await manage.look(userId, { chatId });
        return manage.save(userId, { chatId, version: chat.version, patch });
    };
    const shown = ({ chat }) => ({ text: describeChat(chat) });
    switch (word) {
        case "":
            return shown(await manage.look(userId, { chatId }));
        case "add":
            return shown(
                await manage.addRequired(userId, { chatId, ref: rest }),
            );
        case "remove": {
            const found = await manage.requiredByRef(userId, chatId, rest);
            return shown(
                await manage.dropRequired(userId, {
                    chatId,
                    requiredId: found.chatId,
                }),
            );
        }
        case "on":
        case "off":
            return shown(await save({ enabled: word === "on" }));
        case "delete":
        case "mute":
            return shown(await save({ action: word }));
        case "arrivals":
            return shown(await save({ onJoin: rest.toLowerCase() !== "off" }));
        case "requests": {
            const { chat } = await manage.look(userId, { chatId });
            const on = rest.toLowerCase() !== "off";
            return on === chat.requests
                ? shown({ chat })
                : askRequests(chat, on);
        }
        case "allow":
        case "disallow": {
            const on = word === "allow";
            await manage.setAllowed(userId, {
                chatId,
                personId: personOf(rest, reply),
                on,
            });
            return {
                text: on
                    ? "They can post here without joining."
                    : "They have to join again before they post.",
            };
        }
        case "unmute": {
            const all = rest.toLowerCase() === "all";
            await manage.unmute(userId, {
                chatId,
                personId: all ? undefined : personOf(rest, reply),
            });
            return {
                text: all
                    ? "Unmuting everyone I muted here."
                    : "Unmuted, if it was me who muted them.",
            };
        }
    }
}

async function privately({ name, args, userId, reply }) {
    const { owner } = await access();
    const isOwner = owner === userId;
    if (await isShutOut(userId))
        return {
            text: withHint(
                "This bot is private.",
                "Only its owner can use it. You can run your own: the code is on GitHub.",
            ),
        };
    switch (name) {
        case "start":
            return {
                text: [
                    `<b>${NAME}</b>`,
                    ABOUT,
                    ...(owner === null
                        ? [
                              "",
                              "<i>Nobody runs this bot yet. Send /claim to take charge of it.</i>",
                          ]
                        : []),
                ].join("\n"),
                reply_markup: await appButton(),
            };
        case "settings":
            return {
                text: "Choose your chats and what people have to join.",
                reply_markup: await appButton(),
            };
        case "fsub": {
            const [ref, ...more] = args.split(/\s+/);
            if (!ref)
                return {
                    text: withHint(
                        FSUB_HELP("@chat"),
                        "@chat is the group or channel to change. An ID works too.",
                    ),
                    reply_markup: await appButton(),
                };
            const { found } = await manage.resolve(userId, { ref });
            return fsub({
                userId,
                chatId: found.chatId,
                args: more.join(" "),
            });
        }
        case "transfer":
        case "private":
        case "broadcast":
            if (!isOwner) return { text: OWNER_ONLY };
            if (name === "transfer") return askTransfer(userId, args);
            if (name === "private")
                return privacyPanel((await access()).private);
            return reply
                ? broadcast.ask(userId, reply)
                : {
                      text: withHint(
                          "Which message?",
                          "Write it to me first, then reply to it with /broadcast.",
                      ),
                  };
        default:
            return {
                text: [
                    `<b>${NAME}</b>`,
                    "/settings opens the app, where everything is.",
                    "",
                    "<b>In a group</b>",
                    FSUB_HELP(),
                    "",
                    "<i>Here it works too, with the chat first: </i><code>/fsub @chat mute</code>",
                    ...(isOwner
                        ? [
                              "",
                              "<b>You run this bot</b>",
                              "/broadcast sends everyone the message you reply to",
                              "/private keeps the bot to yourself",
                              "/transfer hands it to someone else",
                          ]
                        : []),
                ].join("\n"),
            };
    }
}

/** The `command` job. */
export async function runCommand(command) {
    const { chatId, threadId, messageId, inGroup, anonymous } = command;
    const { ephemeralId, userId } = command;
    let answer;
    try {
        if (anonymous)
            answer = {
                text: withHint(
                    "You post as the group, so I can't see who you are.",
                    "Send me the command in private, or turn off Remain Anonymous.",
                ),
            };
        else
            answer = inGroup
                ? await fsub({ ...command, chatId })
                : await privately(command);
    } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        // Or any member could make the bot talk in the group.
        if (inGroup && error.code === "NOT_ADMIN") return;
        answer = { text: escapeHtml(error.message) };
    }
    const send = (more) =>
        api.sendMessage({
            chat_id: chatId,
            message_thread_id: threadId,
            parse_mode: "HTML",
            link_preview_options: { is_disabled: true },
            ...answer,
            ...more,
        });
    const openly = {
        reply_parameters: {
            message_id: messageId,
            allow_sending_without_reply: true,
        },
    };
    if (!inGroup) return void (await send());
    if (anonymous) return void (await send(openly));
    // How a chat is set up is between its admin and the bot.
    const alone = {
        ephemeral_message_parameters: { receiver_user_id: userId },
    };
    try {
        await send(
            ephemeralId
                ? {
                      ...alone,
                      reply_parameters: { ephemeral_message_id: ephemeralId },
                  }
                : alone,
        );
    } catch (error) {
        if (error?.code !== 400) throw error;
        // Too late to reply to it, or this chat has no such messages.
        await send(ephemeralId ? alone : openly);
    }
}
