import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { createApp, secretFor, verifyInitData } from "../server/app.js";
import { sqlite } from "../server/sdk.js";
import { base64 } from "../tgcloud/lib/base64.js";
import { enqueue, runJobs } from "../tgcloud/lib/queue.js";
import * as store from "../tgcloud/lib/store.js";
import {
    ADMIN,
    enqueued,
    GROUP,
    isDue,
    jobs,
    message,
    protect,
    setup,
    USER,
} from "./helpers/bot.js";

setup();

test("no query reads a whole table that grows", async () => {
    const seen = new Set();
    const { query } = sqlite;
    sqlite.query = function (sql) {
        seen.add(sql);
        return query.call(this, sql);
    };
    try {
        await protect();
        await store.addMute(GROUP, USER, 1);
        const args = {
            saveChat: [{ id: -5, type: "group", title: "x" }],
            addProtected: [{ id: -5, type: "group", title: "x" }, ADMIN],
            saveProtected: [GROUP, 0, await store.getProtected(GROUP)],
            migrate: [-5, -6],
            setGuard: [GROUP, true],
            saveUser: [{ id: 1, first_name: "x" }, true],
            usersNamed: ["x"],
            countReachable: [1],
            reachableAfter: [1, 2, 3],
            peopleIn: [GROUP, "x", 5],
            photosFor: [1, [GROUP]],
            mutedIn: [1, [GROUP]],
            addRequired: [GROUP, { id: -5, type: "group", title: "x" }, null],
            removeProtected: [-6],
        };
        for (const [name, fn] of Object.entries(store))
            await fn(...(args[name] ?? [GROUP, 1, 1]));
    } finally {
        delete sqlite.query;
    }
    const scans = [...seen].flatMap((sql) =>
        /^\s*(SELECT|UPDATE|DELETE|INSERT|WITH)/i.test(sql)
            ? sqlite
                  .query(`EXPLAIN QUERY PLAN ${sql}`)
                  .all()
                  .filter(({ detail }) =>
                      /^SCAN (users|mutes|allowed|u|jobs)\b(?!.*INDEX)/.test(
                          detail,
                      ),
                  )
                  .map(({ detail }) => `${detail}: ${sql}`)
            : [],
    );
    expect(seen.size).toBeGreaterThan(40);
    expect(scans).toEqual([]);
});

test("a job that throws is tried again, then given up on", async () => {
    let runs = 0;
    const lost = [];
    const handlers = {
        x: () => {
            runs++;
            throw new Error("bug");
        },
    };
    await enqueue("x", [{ a: 1 }]);
    for (let i = 0; i < 9; i++) {
        isDue();
        await runJobs(handlers, {
            dropped: { x: (input) => lost.push(input) },
        });
    }
    expect(runs).toBe(4);
    expect(lost).toEqual([{ a: 1 }]);
    expect(jobs()).toEqual([]);
});

test("a killed run's job comes back, and a step goes on where it was", async () => {
    await enqueue("x", [{ n: 0 }]);
    // Claimed by a run that died.
    sqlite.run("UPDATE jobs SET started = 1, tries = 1, due_at = unixepoch()");
    const seen = [];
    const handlers = {
        x: ({ n }) => {
            seen.push(n);
            return n < 2 ? { next: { n: n + 1 } } : undefined;
        },
    };
    for (let i = 0; i < 3; i++) await runJobs(handlers);
    expect(seen).toEqual([0, 1, 2]);
    expect(jobs()).toEqual([]);
    expect(enqueued.every((t) => t.name === "runJobs")).toBe(true);
});

test("base64 is the real one", () => {
    for (const n of [0, 1, 2, 3, 300]) {
        const bytes = Uint8Array.from({ length: n }, (_, i) => i % 256);
        expect(base64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
    }
});

// --- the webhook server ----------------------------------------------------------

const TOKEN = "1:abc";
const sign = (fields, token = TOKEN) => {
    const data = Object.entries(fields)
        .map(([key, value]) => `${key}=${value}`)
        .sort()
        .join("\n");
    const key = createHmac("sha256", "WebAppData").update(token).digest();
    return new URLSearchParams({
        ...fields,
        hash: createHmac("sha256", key).update(data).digest("hex"),
    }).toString();
};
const now = () => Math.floor(Date.now() / 1000);
const user = JSON.stringify({ id: ADMIN, first_name: "Boss" });

test("takes only fresh init data that Telegram signed", () => {
    const good = sign({ auth_date: now(), user });
    expect(verifyInitData(good, TOKEN).user.id).toBe(ADMIN);
    expect(verifyInitData(good.replace("Boss", "Bess"), TOKEN)).toBeNull();
    expect(verifyInitData(good, "2:other")).toBeNull();
    expect(verifyInitData(sign({ auth_date: 5, user }), TOKEN)).toBeNull();
    for (const bad of [null, "", "hash=", "hash=zz"])
        expect(verifyInitData(bad, TOKEN)).toBeNull();
});

test("serves updates and endpoints to nobody else", async () => {
    await protect();
    const app = await createApp({ token: TOKEN, dist: import.meta.dir });
    const post = (path, body, headers) =>
        app.fetch(
            new Request(`http://x${path}`, {
                method: "POST",
                body: JSON.stringify(body),
                headers,
            }),
        );
    const update = { update_id: 1, message: message() };
    expect((await post("/webhook", update)).status).toBe(401);
    expect(jobs()).toEqual([]);
    const secret = { "x-telegram-bot-api-secret-token": secretFor(TOKEN) };
    expect((await post("/webhook", update, secret)).status).toBe(200);
    expect(jobs()).toHaveLength(1);

    expect((await post("/api/bootstrap", {})).status).toBe(401);
    const signed = { "x-init-data": sign({ auth_date: now(), user }) };
    const answer = await post("/api/bootstrap", {}, signed);
    expect((await answer.json()).chats).toHaveLength(1);
    expect((await post("/api/constructor", {}, signed)).status).toBe(404);
    const refused = await post("/api/setPrivate", { on: true }, signed);
    expect(refused.status).toBe(400);
    expect((await refused.json()).parameters.code).toBe("NOT_OWNER");
});
