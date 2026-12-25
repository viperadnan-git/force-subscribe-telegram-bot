import { api, kv } from "sdk";
import { describe, isUnreachable } from "./errors.js";
import { pooled } from "./pool.js";
import { enqueue } from "./queue.js";
import { bold, plural, withHint } from "./shared/text.js";
import * as store from "./store.js";

export const CAST = "cast:";

// The one that is going out: `{ id, admin, message, panel, total, stop? }`.
// How far it got is in its job.
const KEY = "broadcast";
const KEEP = 86_400;

// People in a step, at most one step a second: under Telegram's limit for a
// bot, with room for everything else it sends.
const BATCH = 20;
const TRIES = 3;

const people = (n) => plural(n, "person", "people");

/** The question before a broadcast: `message` is what the owner replied to. */
export async function ask(admin, message) {
    if (await kv.get(KEY))
        return {
            text: "Another broadcast is still going out. Wait for it, or stop it.",
        };
    const count = await store.countReachable(admin);
    if (!count) return { text: "Nobody else has started this bot yet." };
    return {
        text: withHint(
            `Send this to ${bold(people(count))}?`,
            "You can stop it part way, but not take back what was sent.",
        ),
        reply_markup: {
            inline_keyboard: [
                [
                    {
                        text: "Send",
                        callback_data: `${CAST}send:${message}`,
                        style: "primary",
                    },
                    { text: "Cancel", callback_data: `${CAST}no` },
                ],
            ],
        },
    };
}

/** The owner tapped Send, Cancel or Stop. `panel`: the message it was on. */
export async function pressed(admin, action, panel) {
    const [what, message] = action.split(":");
    if (what === "no") return { text: "Cancelled. I sent nothing." };
    if (what === "stop") return stop(panel);
    const total = await store.countReachable(admin);
    const cast = {
        id: String(panel),
        admin,
        message: Number(message),
        panel,
        total,
    };
    // Pressed twice, or this job ran twice: once is enough.
    const used = `cast:used:${cast.id}`;
    if (!(await kv.add(used, 1, { ttl: KEEP })))
        return { toast: "I have that one already." };
    if (!(await kv.compareAndSwap(KEY, null, cast, { ttl: KEEP })).ok) {
        await kv.delete(used);
        return { toast: "Another broadcast is still going out." };
    }
    // Nothing may wait for Telegram before this: a run killed in between would
    // leave a broadcast that is marked as going out and never does.
    try {
        await enqueue("broadcast", [{ id: cast.id }], { priority: 1 });
    } catch (error) {
        await kv.delete(KEY);
        await kv.delete(used);
        throw error;
    }
    return { toast: "Sending." };
}

async function stop(panel) {
    for (;;) {
        const cast = await kv.get(KEY);
        if (cast?.id !== String(panel))
            return { toast: "That one is already over." };
        const { ok } = await kv.compareAndSwap(
            KEY,
            cast,
            { ...cast, stop: true },
            { ttl: KEEP },
        );
        if (ok) return { toast: "Stopping." };
    }
}

const progress = (cast, done) => ({
    text: `Sending: <b>${done}</b> of ${people(cast.total)}.`,
    reply_markup: {
        inline_keyboard: [[{ text: "Stop", callback_data: `${CAST}stop` }]],
    },
});

const show = (cast, { text, reply_markup }) =>
    api
        .editMessageText({
            chat_id: cast.admin,
            message_id: cast.panel,
            text,
            parse_mode: "HTML",
            reply_markup,
        })
        .catch(() => {});

/** Nothing is left to do once this is said, so it is said first. */
async function finish(cast, how, sent, failed) {
    await show(cast, {
        text: withHint(
            `${how} I sent it to ${bold(people(sent))}.`,
            failed
                ? `${people(failed)} could not get it. They may have blocked me.`
                : "Nobody was missed.",
        ),
    });
    await kv.delete(KEY);
}

// A killed step saves nothing, so whoever got it is marked, and the next run
// skips them. In seconds: that run comes within a minute or two.
const MARK = 900;
const markOf = (id, userId) => `cast:${id}:${userId}`;

/** One step of the `broadcast` job: whoever has to be tried again, then the
 * next people after `after`. */
export async function sendStep({
    id,
    after = 0,
    retry = [],
    sent = 0,
    failed = 0,
}) {
    const cast = await kv.get(KEY, { consistent: true });
    if (cast?.id !== id) return;
    if (cast.stop) return finish(cast, "Stopped.", sent, failed);

    if (!after && !retry.length) await show(cast, progress(cast, 0));

    const room = BATCH - retry.length;
    const fresh = await store.reachableAfter(after, cast.admin, room);
    const batch = [...retry, ...fresh.map((to) => ({ to, tries: 0 }))];
    const marks = batch.length
        ? await kv.getMany(batch.map(({ to }) => markOf(id, to)))
        : [];
    const again = [];
    let wait = 1;
    let gone = false;
    await pooled(
        batch.map((person, i) => ({ ...person, got: marks[i] })),
        async ({ to, tries, got }) => {
            if (got) return sent++;
            try {
                await api.copyMessage({
                    chat_id: to,
                    from_chat_id: cast.admin,
                    message_id: cast.message,
                });
                sent++;
                await kv.set(markOf(id, to), 1, { ttl: MARK }).catch(() => {});
            } catch (error) {
                const pause = error?.parameters?.retry_after;
                if (
                    /message to copy not found|can't be copied/i.test(
                        describe(error),
                    )
                )
                    gone = true;
                else if (pause) {
                    wait = Math.max(wait, pause);
                    again.push({ to, tries });
                } else if (isUnreachable(error)) {
                    failed++;
                    await store.setUnreachable(to);
                } else if (tries + 1 < TRIES)
                    again.push({ to, tries: tries + 1 });
                else failed++;
            }
        },
        BATCH,
    );
    if (gone)
        return finish(
            cast,
            "I can't copy that message, so I stopped.",
            sent,
            failed,
        );
    if (!again.length && fresh.length < room)
        return finish(cast, "Done.", sent, failed);
    await show(cast, progress(cast, sent + failed));
    return {
        next: { id, after: fresh.at(-1) ?? after, retry: again, sent, failed },
        delay: wait,
    };
}

/** The job was given up on: say so, and let the next one start. */
export async function lostCast({ id, sent = 0, failed = 0 }) {
    const cast = await kv.get(KEY);
    if (cast?.id === id)
        await finish(cast, "Something went wrong, so I stopped.", sent, failed);
}
