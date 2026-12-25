// A thin stand-in for the platform's `sdk`, on Bun and SQLite. tsconfig.json
// points the bot's imports here. The tests run on it too.

import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

/** What the server or a test fills in. */
export const host = {
    /** Calls the Bot API: (method, params) => result. */
    call: async () => {
        throw new Error("No bot connected");
    },
    /** Runs a task: (name, input, ctx). */
    runTask: async () => {},
    fetch: (...args) => globalThis.fetch(...args),
};

class SdkError extends Error {
    constructor(description, parameters = {}) {
        super(description);
        this.description = description;
        this.parameters = parameters;
    }
}
export class BotApiError extends SdkError {
    constructor(code, description, parameters) {
        super(description, parameters);
        this.code = code;
    }
}
export class EndpointError extends SdkError {}
export class KvError extends SdkError {}
export class CacheError extends SdkError {}
export class TaskError extends SdkError {}

export const api = new Proxy(
    {},
    {
        // No file downloads: chat photos are for Telegram Serverless only.
        get: (_, method) =>
            method === "getFileContent" && !host.files
                ? undefined
                : (params) => host.call(method, params),
    },
);
export const fetch = (...args) => host.fetch(...args);

// --- db -------------------------------------------------------------------

const path = process.env.DATABASE_PATH || ":memory:";
if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

export const sqlite = new Database(path);
sqlite.run("PRAGMA journal_mode = WAL");
sqlite.run("PRAGMA busy_timeout = 5000");

const query = (text, params = {}) => sqlite.query(text).all(params);

export const db = {
    all: async (text, params) => query(text, params),
    get: async (text, params) => query(text, params)[0] ?? null,
    async run(text, params) {
        const rows = query(text, params);
        const [{ n }] = query("SELECT changes() AS n");
        return { rows, rowsAffected: n };
    },
};

export function createTables(schema) {
    for (const table of Object.values(schema))
        for (const statement of table.ddl()) sqlite.run(statement);
}

// --- kv and cache ---------------------------------------------------------

const MAX_VALUE = 65_536;
const now = () => Date.now() / 1000;

function store(name, Failure) {
    sqlite.run(
        `CREATE TABLE IF NOT EXISTS ${name} (key TEXT PRIMARY KEY, value TEXT NOT NULL, until REAL)`,
    );
    const read = (key) => {
        if (!/^[\w\-.:/]{1,128}$/.test(key))
            throw new Failure(`Bad key ${key}`);
        const [row] = query(
            `SELECT value FROM ${name} WHERE key = ? AND (until IS NULL OR until > ?)`,
            [key, now()],
        );
        return row ? JSON.parse(row.value) : null;
    };
    const write = (key, value, { ttl } = {}) => {
        const json = JSON.stringify(value);
        if (json === undefined || json === "null")
            throw new TypeError("A value cannot be null");
        if (Buffer.byteLength(json) > MAX_VALUE)
            throw new Failure("LIMIT_EXCEEDED");
        if (ttl !== undefined && !(Number.isInteger(ttl) && ttl > 0))
            throw new TypeError(`Bad ttl ${ttl}`);
        query(`INSERT OR REPLACE INTO ${name} VALUES (?, ?, ?)`, [
            key,
            json,
            ttl ? now() + ttl : null,
        ]);
    };
    return {
        get: async (key) => read(key),
        getMany: async (keys) => {
            if (keys.length > 100) throw new Failure("LIMIT_EXCEEDED");
            return keys.map(read);
        },
        async set(key, value, options) {
            read(key);
            write(key, value, options);
            return true;
        },
        async add(key, value, options) {
            if (read(key) !== null) return false;
            write(key, value, options);
            return true;
        },
        async delete(key) {
            const had = read(key) !== null;
            query(`DELETE FROM ${name} WHERE key = ?`, [key]);
            return had;
        },
        async incr(key, delta = 1, options) {
            const next = (read(key) ?? 0) + delta;
            write(key, next, options);
            return next;
        },
        async compareAndSwap(key, expected, value, options) {
            const current = read(key);
            if (JSON.stringify(current) !== JSON.stringify(expected))
                return { ok: false, value: current };
            write(key, value, options);
            return { ok: true, value };
        },
        /** Not in the SDK: the server's own housekeeping. */
        prune: () =>
            query(`DELETE FROM ${name} WHERE until <= ?`, [now()]) && undefined,
        clear: () => query(`DELETE FROM ${name}`),
    };
}
export const kv = store("sdk_kv", KvError);
export const cache = store("sdk_cache", CacheError);

// --- tasks ----------------------------------------------------------------

export const tasks = {
    async enqueue(name, input = {}, { delay = 0 } = {}) {
        if (!Number.isInteger(delay) || delay < 0 || delay > 86_400)
            throw new TypeError(`Bad delay ${delay}`);
        await host.runTask(name, input, delay);
    },
};
