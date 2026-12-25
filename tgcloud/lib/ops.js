import { EndpointError, kv } from "sdk";
import { describe, Refusal } from "./errors.js";
import { enter } from "./join.js";
import * as manage from "./manage.js";
import { prepare } from "./picker.js";
import { enqueue } from "./queue.js";

// An endpoint lives for seconds and a call to Telegram may stall for longer,
// so whatever asks Telegram is an op: endpoints/run queues it and answers with
// its id, a job does the work, and the app asks endpoints/getOp how it went.
// An op may run twice, and the second run has to end as the first did.

const bad = () =>
    new EndpointError("Close the app, open it again, and try once more.", {
        code: "BAD_INPUT",
    });

const chatId = (value) => {
    if (!Number.isSafeInteger(value) || value >= 0) throw bad();
    return value;
};
const personId = (value) => {
    if (!Number.isSafeInteger(value) || value <= 0) throw bad();
    return value;
};
const words = (value = "") => {
    if (typeof value !== "string" || value.length > 300) throw bad();
    return value;
};
const flag = (value) => {
    if (typeof value !== "boolean") throw bad();
    return value;
};
const count = (value) => {
    if (!Number.isSafeInteger(value) || value < 0) throw bad();
    return value;
};
const role = (value) => {
    if (value !== "protect" && value !== "require") throw bad();
    return value;
};
const patch = (value) => {
    if (!value || typeof value !== "object") throw bad();
    const { enabled, requests, onJoin, action } = value;
    return { enabled, requests, onJoin, action };
};

// What each op takes, and what does it: (userId, input) => answer.
const OPS = {
    look: [{ chatId }, manage.look],
    add: [
        { ref: words },
        async (userId, input) => {
            const { found } = await manage.resolve(userId, input);
            return manage.add(userId, found);
        },
    ],
    save: [{ chatId, version: count, patch }, manage.save],
    remove: [{ chatId }, manage.remove],
    addRequired: [{ chatId, ref: words }, manage.addRequired],
    dropRequired: [{ chatId, requiredId: chatId }, manage.dropRequired],
    people: [{ chatId, search: words }, manage.people],
    setAllowed: [{ chatId, personId, on: flag }, manage.setAllowed],
    unmute: [
        { chatId, personId: (v) => (v === undefined ? v : personId(v)) },
        manage.unmute,
    ],
    pick: [{ role }, prepare],
    enter: [
        { chatId },
        async (userId, input) => {
            const absent = await enter({ ...input, userId, sure: true });
            return {
                state: !absent ? "closed" : absent.length ? "missing" : "in",
                missing: (absent ?? []).map((chat) => chat.chatId),
            };
        },
    ],
};

// Seconds. Far longer than the app waits.
const TTL = 600;
const key = (userId, id) => `op:${userId}:${id}`;

/** Queues the work and returns the id to ask about. */
export async function startOp(userId, kind, input) {
    if (!Object.hasOwn(OPS, kind)) throw bad();
    const [shape] = OPS[kind];
    const clean = Object.fromEntries(
        Object.entries(shape).map(([name, read]) => [name, read(input[name])]),
    );
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    await kv.set(key(userId, id), { done: false }, { ttl: TTL });
    // Someone is looking at a screen: before everything else.
    await enqueue("op", [{ id, userId, kind, input: clean }], { priority: -1 });
    return id;
}

// Consistent: written by another run a moment ago.
export const readOp = (userId, id) =>
    kv.get(key(userId, id), { consistent: true });

const end = (userId, id, outcome) =>
    kv.set(key(userId, id), { done: true, ...outcome }, { ttl: TTL });

const FAILED = {
    refused: {
        message: "Something went wrong on my side. Try again.",
        code: "FAILED",
    },
};

/** The `op` job. Never throws: nobody waits long enough for a retry. */
export async function runOp({ id, userId, kind, input }) {
    // Done by a run that was then killed, or too old for anyone to ask about.
    if ((await readOp(userId, id))?.done !== false) return;
    let outcome;
    try {
        outcome = { result: await OPS[kind][1](userId, input) };
    } catch (error) {
        if (error instanceof Refusal)
            outcome = {
                refused: { message: error.message, code: error.code },
            };
        else if (error?.parameters?.retry_after)
            outcome = {
                refused: {
                    message: `Telegram asked me to slow down. Try again in ${error.parameters.retry_after} seconds.`,
                    code: "BUSY",
                },
            };
        else {
            console.warn(`op ${kind} failed: ${describe(error)}`);
            outcome = FAILED;
        }
    }
    await end(userId, id, outcome);
}

export const lostOp = ({ id, userId }) => end(userId, id, FAILED);
