// The platform's half of the bot: runs handlers, endpoints and tasks, checks
// who calls, and serves the Mini App.

import { createHmac, timingSafeEqual } from "node:crypto";
import { readdirSync } from "node:fs";
import { join, normalize } from "node:path";
import { BotApiError, EndpointError, host } from "./sdk.js";

const root = join(import.meta.dir, "..");

const modules = async (folder) => {
    const found = {};
    for (const file of readdirSync(join(root, "tgcloud", folder)))
        if (file.endsWith(".js"))
            found[file.slice(0, -3)] = (
                await import(join(root, "tgcloud", folder, file))
            ).default;
    return found;
};

const hmac = (key, data) => createHmac("sha256", key).update(data).digest();

const same = (a, b) => {
    const [x, y] = [Buffer.from(a), Buffer.from(b)];
    return x.length === y.length && timingSafeEqual(x, y);
};

// Seconds. The app is opened again well before.
const FRESH = 86_400;

/** The Mini App's init data if Telegram signed it for this bot, or null. */
export function verifyInitData(raw, token) {
    const params = new URLSearchParams(raw ?? "");
    const hash = params.get("hash") ?? "";
    params.delete("hash");
    const data = [...params]
        .map(([key, value]) => `${key}=${value}`)
        .sort()
        .join("\n");
    const wanted = hmac(hmac("WebAppData", token), data).toString("hex");
    if (!same(hash, wanted)) return null;
    if (Date.now() / 1000 - Number(params.get("auth_date")) > FRESH)
        return null;
    try {
        const all = Object.fromEntries(params);
        return { ...all, user: all.user && JSON.parse(all.user) };
    } catch {
        return null;
    }
}

/** Derived, so it is the same after a restart and never has to be set. */
export const secretFor = (token) =>
    createHmac("sha256", token).update("webhook").digest("hex");

/** Connects the SDK stand-in to the Bot API. */
export function connect(token) {
    host.call = async (method, params = {}) => {
        const response = await fetch(
            `https://api.telegram.org/bot${token}/${method}`,
            {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(params),
                signal: AbortSignal.timeout(30_000),
            },
        );
        const body = await response.json();
        if (body.ok) return body.result;
        throw new BotApiError(
            body.error_code,
            body.description,
            body.parameters,
        );
    };
}

export async function createApp({ token, dist = join(root, "dist") }) {
    const [handlers, endpoints, tasks] = await Promise.all(
        ["handlers", "endpoints", "tasks"].map(modules),
    );
    const secret = secretFor(token);

    const runTask = async (name, input, ctx = {}) => {
        try {
            await tasks[name](input, { task: { name, ...ctx } });
        } catch (error) {
            console.error(`task ${name}:`, error);
        }
    };
    host.runTask = async (name, input, delay) => {
        if (!tasks[name]) throw new Error(`No task ${name}`);
        // Lost on a restart, which is what the schedule is for.
        setTimeout(runTask, delay * 1000, name, input).unref?.();
    };

    async function update(request) {
        const sent = request.headers.get("x-telegram-bot-api-secret-token");
        if (!same(sent ?? "", secret))
            return new Response(null, { status: 401 });
        const body = await request.json();
        const type = Object.keys(body).find((key) =>
            Object.hasOwn(handlers, key),
        );
        try {
            if (type) await handlers[type](body[type], { update: body });
        } catch (error) {
            // Telegram would send a refused update again and again.
            console.error(`handler ${type}:`, error);
        }
        return new Response();
    }

    async function call(name, request) {
        const raw = request.headers.get("x-init-data");
        const initData = verifyInitData(raw, token);
        const refuse = (status, message, parameters = {}) =>
            Response.json({ message, parameters }, { status });
        if (!initData)
            return refuse(401, "Open this app from the bot in Telegram.");
        if (!Object.hasOwn(endpoints, name)) return refuse(404, "Not found.");
        try {
            const input = await request.json();
            return Response.json(
                (await endpoints[name](input, { initData })) ?? null,
            );
        } catch (error) {
            if (error instanceof EndpointError)
                return refuse(400, error.message, error.parameters);
            console.error(`endpoint ${name}:`, error);
            return refuse(500, "Something went wrong. Try again.");
        }
    }

    async function page(pathname) {
        const file = Bun.file(join(dist, normalize(pathname)));
        if (pathname !== "/" && (await file.exists()))
            return new Response(file, {
                headers: pathname.startsWith("/assets/")
                    ? { "cache-control": "public, max-age=31536000, immutable" }
                    : {},
            });
        // Tells the app to call this server and not the platform.
        const html = await Bun.file(join(dist, "index.html")).text();
        return new Response(
            html.replace(
                "</head>",
                '<meta name="api" content="self" /></head>',
            ),
            {
                headers: {
                    "content-type": "text/html; charset=utf-8",
                    "cache-control": "no-cache",
                },
            },
        );
    }

    return {
        updates: Object.keys(handlers),
        runTask,
        /** For Bun.serve. */
        fetch(request) {
            const { pathname } = new URL(request.url);
            if (request.method === "POST") {
                if (pathname === "/webhook") return update(request);
                if (pathname.startsWith("/api/"))
                    return call(pathname.slice(5), request);
            }
            if (request.method !== "GET")
                return new Response(null, { status: 405 });
            return page(decodeURIComponent(pathname));
        },
    };
}
