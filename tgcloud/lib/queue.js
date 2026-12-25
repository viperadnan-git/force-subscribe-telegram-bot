import { db, kv, tasks } from "sdk";
import { describe } from "./errors.js";
import { pooled } from "./pool.js";

// Whatever asks Telegram is a job: a call can stall for longer than a handler
// or an endpoint lives, and a platform task is never retried.

// Jobs a run starts at once. Each may end in a wake-up, and a run has few.
const BATCH = 8;
const TRIES = 4;
// Runs of one try that may be killed. That is not a failed try: now and then
// Telegram never answers (docs/platform-limits.md).
const KILLS = 6;
const LIVE = `((tries < ${TRIES} OR started > 0) AND started < ${KILLS})`;
// Seconds, longer than a task lives.
const LEASE = 35;

/** Saves one job per input, then wakes the worker. Throws if not saved.
 * `priority`: lowest first, so bulk work gets 1 or more. */
export async function enqueue(kind, inputs, { delay = 0, priority = 0 } = {}) {
    if (!inputs.length) return;
    await db.run(
        `INSERT INTO jobs (kind, input, due_at, priority)
         SELECT :kind, value, unixepoch() + :delay, :priority
         FROM json_each(:inputs)`,
        {
            ":kind": kind,
            ":delay": delay,
            ":priority": priority,
            ":inputs": JSON.stringify(inputs),
        },
    );
    await wake(delay);
}

/** Run by tasks/runJobs. A step may run twice, if its run is killed.
 * A handler returns nothing when the job is done, or `{ next, delay }` to run
 * again with `next` as its input. One that throws is retried.
 * `dropped[kind]` gets the input of a job that was given up on. */
export async function runJobs(handlers, { sweep = false, dropped = {} } = {}) {
    if (sweep) await tidy(dropped);
    // Claiming moves the job into the future: if this run dies, it comes due
    // again by itself.
    const { rows: jobs } = await db.run(
        `UPDATE jobs SET started = started + 1, tries = tries + (started = 0),
                         due_at = unixepoch() + ${LEASE}
         WHERE id IN (SELECT id FROM jobs
                      WHERE due_at <= unixepoch() AND ${LIVE}
                      ORDER BY priority, due_at, id LIMIT ${BATCH})
         RETURNING id, kind, input, tries`,
    );
    // Before the work as well as after: this run may not live to do the second.
    await Promise.all([
        wakeForNext(),
        pooled(
            jobs,
            async (job) => {
                if (await step(job, handlers, dropped)) await wakeForNext();
            },
            BATCH,
        ),
    ]);
}

/** True if the job runs again later. */
async function step({ id, kind, input, tries }, handlers, dropped) {
    const again = async (delay, spent, next) => {
        await db.run(
            `UPDATE jobs SET started = 0, tries = :tries, input = :input,
                             due_at = unixepoch() + :delay
             WHERE id = :id`,
            { ":id": id, ":tries": spent, ":input": next, ":delay": delay },
        );
        return true;
    };
    try {
        const result = await handlers[kind](JSON.parse(input));
        if (result?.next)
            return await again(
                result.delay ?? 0,
                0,
                JSON.stringify(result.next),
            );
    } catch (error) {
        // Flood control is not the job's fault, so it costs no try.
        const wait = error?.parameters?.retry_after;
        if (wait) return again(wait, tries - 1, input);
        console.warn(`job ${kind} failed: ${describe(error)}`);
        // No code: a network fault, or a bug a deploy may fix.
        if (!(error?.code < 500) && tries < TRIES)
            return again(5 * 4 ** (tries - 1), tries, input);
        await giveUp(dropped, kind, input);
    }
    await db.run("DELETE FROM jobs WHERE id = :id", { ":id": id });
    return false;
}

/** Drops what is spent. */
async function tidy(dropped) {
    const { rows } = await db.run(
        `DELETE FROM jobs WHERE NOT (${LIVE}) AND due_at <= unixepoch()
         RETURNING kind, input`,
    );
    for (const { kind, input } of rows) {
        console.warn(`job ${kind} was killed too often`);
        await giveUp(dropped, kind, input);
    }
}

/** So the job's feature is not left half done. */
async function giveUp(dropped, kind, input) {
    try {
        await dropped[kind]?.(JSON.parse(input));
    } catch (error) {
        console.warn(`could not give up a ${kind}: ${describe(error)}`);
    }
}

// The jobs are saved, so a refusal only means waiting for the schedule.
async function wake(delay = 0) {
    try {
        await tasks.enqueue("runJobs", {}, { delay });
    } catch (error) {
        console.warn(`could not wake the worker: ${error?.message}`);
    }
}

const PLANNED = "jobs:wake"; // when the next delayed wake-up is, unix seconds

/** Wakes the worker when a job next comes due. One delayed wake-up is planned
 * at a time, or they multiply. */
async function wakeForNext() {
    try {
        const { wait } = await db.get(
            `SELECT min(due_at) - unixepoch() AS wait FROM jobs WHERE ${LIVE}`,
        );
        if (wait === null) return;
        const delay = Math.min(Math.max(wait, 0), 3600);
        if (delay > 0) {
            const now = Math.floor(Date.now() / 1000);
            const planned = await kv.get(PLANNED);
            if (planned > now && planned <= now + delay) return;
            await kv.set(PLANNED, now + delay, { ttl: delay + 60 });
        }
        await wake(delay);
    } catch (error) {
        console.warn(`could not plan a wake-up: ${error?.message}`);
    }
}
