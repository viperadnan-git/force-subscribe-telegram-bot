import { api, cache } from "sdk";
import { lostCast, sendStep } from "../lib/broadcast.js";
import { runCommand } from "../lib/commands.js";
import { Refusal } from "../lib/errors.js";
import { check, greet, release } from "../lib/gate.js";
import { alertManagers, recheck } from "../lib/health.js";
import { finish, finishWaiting, handleRequest } from "../lib/join.js";
import { add, forgetChat, verifyList } from "../lib/manage.js";
import { lostOp, runOp } from "../lib/ops.js";
import { releasePaused } from "../lib/owner.js";
import { savePhoto } from "../lib/photos.js";
import { handleShared } from "../lib/picker.js";
import { runPress } from "../lib/press.js";
import { runJobs } from "../lib/queue.js";
import { dropExpiredMutes, longGone } from "../lib/store.js";

// Return: done, or `{ next, delay }` to go on. Throw: tried again, unless
// Telegram refused it for good.
const handlers = {
    call: async ({ method, params }) => {
        await api[method](params);
    },
    post: async ({ command, ...post }) => {
        if (!(await check(post)) && command) await runCommand(command);
    },
    added: ({ userId, chatId }) =>
        add(userId, { chatId }).then(
            () => {},
            (error) => {
                if (!(error instanceof Refusal)) throw error;
            },
        ),
    alert: alertManagers,
    arrived: greet,
    broadcast: sendStep,
    command: runCommand,
    finish,
    joined: finishWaiting,
    op: runOp,
    photo: savePhoto,
    press: runPress,
    recheck,
    release,
    releasePaused,
    request: handleRequest,
    shared: handleShared,
    verify: verifyList,
};
const dropped = { broadcast: lostCast, op: lostOp };

export default async function (_input, ctx) {
    const sweep = Boolean(ctx?.task?.schedule);
    await runJobs(handlers, { sweep, dropped });
    if (sweep && (await cache.add("tidy", 1, { ttl: 3600 }))) {
        await dropExpiredMutes();
        for (const chatId of await longGone()) await forgetChat(chatId);
    }
}
