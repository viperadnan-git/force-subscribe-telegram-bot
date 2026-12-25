// The bot as a webhook server, for running it without Telegram Serverless.
// This folder goes once Serverless is out of beta: nothing in tgcloud/ knows
// about it.

import "dotenv/config";

const { BOT_TOKEN, PUBLIC_URL, PORT = "3000" } = process.env;
if (!BOT_TOKEN || !PUBLIC_URL?.startsWith("https://")) {
    console.error(
        "Set BOT_TOKEN and PUBLIC_URL (with https) in .env. See .env.sample.",
    );
    process.exit(1);
}
process.env.DATABASE_PATH ||= "data/bot.sqlite";

// After the settings are read: the SDK opens the database as it loads.
const { api, cache, createTables, kv } = await import("./sdk.js");
const { connect, createApp, secretFor } = await import("./app.js");
const { APP_URL } = await import("../tgcloud/lib/app.js");

createTables(await import("../tgcloud/schema.js"));
connect(BOT_TOKEN);
const app = await createApp({ token: BOT_TOKEN });
const url = PUBLIC_URL.replace(/\/+$/, "");
await kv.set(APP_URL, url);

Bun.serve({ port: Number(PORT), fetch: app.fetch });
await api.setWebhook({
    url: `${url}/webhook`,
    secret_token: secretFor(BOT_TOKEN),
    allowed_updates: app.updates,
});
await app.runTask("setup", {});

// The schedule in tgcloud.jsonc.
let busy = false;
setInterval(async () => {
    if (busy) return;
    busy = true;
    cache.prune();
    kv.prune();
    await app.runTask("runJobs", {}, { schedule: { name: "jobs" } });
    busy = false;
}, 60_000);

console.log(`Listening on port ${PORT}`);
