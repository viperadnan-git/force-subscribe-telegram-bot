// The bot on the webhook server's SDK, with Telegram played by `respond`.

import { afterEach, beforeEach } from "bun:test";
import assert from "node:assert/strict";
import {
    BotApiError,
    cache,
    createTables,
    host,
    kv,
    sqlite,
} from "../../server/sdk.js";
import * as schema from "../../tgcloud/schema.js";

createTables(schema);

export const BOT = 9;
export const GROUP = -1001;
export const CHANNEL = -1002;
export const ADMIN = 1;
export const USER = 5;

/** Every Bot API call, in order: `{ method, params }`. */
export const calls = [];
/** Every task put on the queue: `{ name, input, delay }`. */
export const enqueued = [];
const answers = new Map();
const unexpected = [];

/** What a method answers: a value, an Error, or a function of the params. A
 * call to one without an answer fails the test. */
export const respond = (method, answer) => answers.set(method, answer);
export const sent = (method) =>
    calls.filter((c) => c.method === method).map((c) => c.params);
export const refuse = (code, description, parameters) =>
    new BotApiError(code, description, parameters);

host.files = true;
host.call = async (method, params) => {
    calls.push({ method, params });
    if (!answers.has(method)) {
        unexpected.push(method);
        throw new Error(`No answer set for ${method}`);
    }
    const answer = answers.get(method);
    const value = typeof answer === "function" ? await answer(params) : answer;
    if (value instanceof Error) throw value;
    return value;
};
host.runTask = async (name, input, delay) => {
    enqueued.push({ name, input, delay });
};

// --- who is where ------------------------------------------------------------

const members = new Map();
const place = (chatId, userId) => `${chatId}:${userId}`;
/** `member`: a status, or a whole ChatMember. */
export const put = (chatId, userId, member) =>
    members.set(
        place(chatId, userId),
        typeof member === "string" ? { status: member } : member,
    );
export const RIGHTS = {
    status: "administrator",
    can_delete_messages: true,
    can_restrict_members: true,
    can_invite_users: true,
};
export const CHATS = new Map();

const getChatMember = ({ chat_id, user_id }) => {
    const member = members.get(place(chat_id, user_id));
    if (member instanceof Error) return member;
    return {
        status: "left",
        user: { id: user_id, first_name: `U${user_id}` },
        ...member,
    };
};
const getChat = ({ chat_id }) => {
    const chat =
        CHATS.get(chat_id) ??
        [...CHATS.values()].find((c) => `@${c.username}` === chat_id);
    return chat ?? refuse(400, "Bad Request: chat not found");
};

// --- jobs ---------------------------------------------------------------------

const { default: runJobs } = await import("../../tgcloud/tasks/runJobs.js");
export const jobs = () =>
    sqlite
        .query(
            "SELECT *, due_at - unixepoch() AS wait FROM jobs ORDER BY priority, id",
        )
        .all()
        .map((job) => ({ ...job, input: JSON.parse(job.input) }));
/** Time passes: every waiting job comes due. */
export const isDue = () => sqlite.run("UPDATE jobs SET due_at = unixepoch()");
export const sweep = () => runJobs({}, { task: { schedule: {} } });
/** Runs the worker until nothing is due. `later`: delayed jobs too. */
export async function drain({ later = false } = {}) {
    for (let i = 0; i < 200; i++) {
        if (later) isDue();
        if (!jobs().some((job) => job.wait <= 0)) return;
        await runJobs({}, {});
    }
    throw new Error("The queue never emptied");
}

// --- updates --------------------------------------------------------------------

const handler = async (name) =>
    (await import(`../../tgcloud/handlers/${name}.js`)).default;
/** An update as the platform hands it over, then the jobs it made. */
export async function update(type, payload) {
    await (await handler(type))(payload, {});
    await drain();
}
let lastId = 100;
export const message = (over = {}) => ({
    message_id: ++lastId,
    chat: { id: GROUP, type: "supergroup", title: "Group" },
    from: { id: USER, first_name: "Ann", username: "ann" },
    text: "hello",
    ...over,
});
export const privately = (from, text, over = {}) =>
    message({
        chat: { id: from, type: "private" },
        from: { id: from, first_name: `U${from}` },
        text,
        ...over,
    });
export const press = (data, over = {}) => ({
    id: "q",
    from: { id: USER, first_name: "Ann" },
    data,
    message: { message_id: 7, chat: { id: GROUP, type: "supergroup" } },
    ...over,
});

/** An op from start to end, as the app sees it. */
export async function op(userId, name, input) {
    const ctx = { initData: { user: { id: userId, first_name: "A" } } };
    const load = async (n) =>
        (await import(`../../tgcloud/endpoints/${n}.js`)).default;
    const { op: id } = await (await load("run"))({ op: name, input }, ctx);
    await drain();
    return (await (await load("getOp"))({ id }, ctx)).result;
}

// --- a group that asks for one channel ----------------------------------------------

const store = await import("../../tgcloud/lib/store.js");

export async function protect(over = {}) {
    await store.addProtected(CHATS.get(GROUP), ADMIN);
    await store.addRequired(GROUP, CHATS.get(CHANNEL), null);
    const chat = await store.getProtected(GROUP);
    await store.saveProtected(GROUP, 0, { ...chat, ...over });
    // Looked up not long ago.
    await cache.set(`fresh:${CHANNEL}`, 1);
}

/** Call once at the top of a test file. */
export function setup() {
    const { warn } = console;
    beforeEach(async () => {
        console.warn = () => {};
        for (const table of Object.values(schema))
            sqlite.run(`DELETE FROM ${table.name}`);
        kv.clear();
        cache.clear();
        for (const map of [answers, members, CHATS]) map.clear();
        for (const list of [calls, enqueued, unexpected]) list.length = 0;
        await cache.set("me", { id: BOT, username: "testbot" });
        CHATS.set(GROUP, { id: GROUP, type: "supergroup", title: "Group" });
        CHATS.set(CHANNEL, {
            id: CHANNEL,
            type: "channel",
            title: "News",
            username: "news",
        });
        for (const id of [GROUP, CHANNEL]) {
            put(id, BOT, RIGHTS);
            put(id, ADMIN, "creator");
        }
        put(GROUP, USER, "member");
        respond("getChatMember", getChatMember);
        respond("getChat", getChat);
        for (const method of [
            "deleteMessage",
            "restrictChatMember",
            "answerCallbackQuery",
            "editMessageText",
            "deleteEphemeralMessage",
            "editEphemeralMessageText",
        ])
            respond(method, true);
        respond("sendMessage", (params) =>
            params.ephemeral_message_parameters
                ? { ephemeral_message_id: ++lastId }
                : { message_id: ++lastId, chat: { id: params.chat_id } },
        );
    });
    afterEach(() => {
        console.warn = warn;
        assert.deepEqual(unexpected, [], "Bot API calls nobody expected");
    });
}
