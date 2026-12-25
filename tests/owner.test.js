import { expect, test } from "bun:test";
import { kv } from "sdk";
import { host } from "../server/sdk.js";
import setPrivate from "../tgcloud/endpoints/setPrivate.js";
import { access } from "../tgcloud/lib/access.js";
import * as store from "../tgcloud/lib/store.js";
import {
    BOT,
    calls,
    drain,
    GROUP,
    isDue,
    jobs,
    press,
    privately,
    protect,
    refuse,
    respond,
    sent,
    setup,
    USER,
    update,
} from "./helpers/bot.js";

setup();
const OWNER = 42;
const TOKEN = "123456:abcdefghijklmnopqrstuvwxyz-ABC";
const said = () => sent("sendMessage").at(-1).text;
const own = (over) =>
    kv.set("access", { owner: OWNER, private: false, ...over });
const tap = (data, from = OWNER) =>
    update(
        "callback_query",
        press(data, {
            from: { id: from, first_name: "O" },
            message: { message_id: 7, chat: { id: from, type: "private" } },
        }),
    );
const tokenIsFor = (id) => {
    host.fetch = async () => ({
        json: async () => ({ ok: true, result: { id } }),
    });
};

test("the first to claim owns the bot, the next needs its token", async () => {
    await update("message", privately(OWNER, "/claim"));
    await update("message", privately(USER, "/claim"));
    expect((await access()).owner).toBe(OWNER);
    tokenIsFor(1);
    await update("message", privately(USER, `/claim ${TOKEN}`));
    expect((await access()).owner).toBe(OWNER);
    tokenIsFor(BOT);
    await update("message", privately(USER, `/claim ${TOKEN}`));
    expect((await access()).owner).toBe(USER);
    expect(sent("deleteMessage")).toHaveLength(2);
});

test("a token is never stored", async () => {
    tokenIsFor(BOT);
    await update("message", privately(OWNER, `/claim ${TOKEN}`));
    await update("message", privately(OWNER, `/help ${TOKEN}`));
    expect(jobs()).toEqual([]);
    expect(JSON.stringify(calls)).not.toContain(TOKEN);
});

test("hands the bot over only to someone who started it", async () => {
    await own();
    await update("message", privately(OWNER, `/transfer ${USER}`));
    expect(said()).toContain("I don't know that person");
    await store.saveUser({ id: USER, first_name: "Ann" }, true);
    await tap(`own:${USER}`, USER);
    expect((await access()).owner).toBe(OWNER);
    await tap(`own:${USER}`);
    expect((await access()).owner).toBe(USER);
});

test("private shuts others out and lifts their mutes", async () => {
    await own();
    await protect({ action: "mute" });
    await store.addMute(GROUP, USER, 9_999_999_999);
    const call = (id) =>
        setPrivate({ on: true }, { initData: { user: { id } } });
    await expect(call(USER)).rejects.toMatchObject({
        parameters: { code: "NOT_OWNER" },
    });
    await call(OWNER);
    await drain({ later: true });
    expect(await store.countMutes(GROUP)).toBe(0);
    await update("message", privately(USER, "/start"));
    expect(said()).toContain("This bot is private");
});

// --- broadcasts ---------------------------------------------------------------

const crowd = async (n) => {
    await own();
    for (let id = 1000; id < 1000 + n; id++)
        await store.saveUser({ id, first_name: `U${id}` }, true);
    respond("copyMessage", { message_id: 1 });
};
const got = () => sent("copyMessage").map((p) => p.chat_id);
const panel = () => sent("editMessageText").at(-1).text;

test("sends to everyone once and says how it went", async () => {
    await crowd(45);
    respond("copyMessage", ({ chat_id }) =>
        chat_id === 1003
            ? refuse(403, "Forbidden: bot was blocked by the user")
            : { message_id: 1 },
    );
    await tap("cast:send:5");
    await tap("cast:send:5"); // a second tap
    await drain({ later: true });
    expect(new Set(got()).size).toBe(45);
    expect(got()).toHaveLength(45);
    expect(panel()).toContain("<b>44 people</b>");
    expect(await store.countReachable(0)).toBe(44);
});

test("shows progress first, and the ending stays", async () => {
    await crowd(1);
    await tap("cast:send:5");
    await drain({ later: true });
    const shown = sent("editMessageText").map((p) => p.text);
    expect(shown[0]).toContain("<b>0</b> of 1 person");
    expect(shown.at(-1)).toContain("Done.");
});

test("goes out even if Telegram never answers the tap", async () => {
    await crowd(3);
    for (const method of ["editMessageText", "answerCallbackQuery"])
        respond(method, () => new Promise(() => {}));
    // The run hangs until it is killed.
    await Promise.race([tap("cast:send:5"), Bun.sleep(50)]);
    for (const method of ["editMessageText", "answerCallbackQuery"])
        respond(method, true);
    await drain({ later: true });
    expect(new Set(got()).size).toBe(3);
    expect(panel()).toContain("Done.");
});

test("only the owner sends or stops one", async () => {
    await crowd(3);
    await tap("cast:send:5", USER);
    expect(sent("copyMessage")).toEqual([]);
});

test("Stop stops it", async () => {
    await crowd(60);
    await tap("cast:send:5");
    await tap("cast:stop");
    await drain({ later: true });
    expect(got().length).toBeLessThan(60);
    expect(panel()).toContain("Stopped.");
    expect(await kv.get("broadcast")).toBeNull();
});

test("a step that was killed sends to nobody twice", async () => {
    await crowd(10);
    respond("copyMessage", ({ chat_id }) => {
        if (chat_id === 1009) throw new Error("killed");
        return { message_id: 1 };
    });
    await tap("cast:send:5");
    respond("copyMessage", { message_id: 1 });
    // The run died before it could save how far it got.
    const { sqlite } = await import("../server/sdk.js");
    sqlite.run("UPDATE jobs SET input = json_object('id', '7')");
    isDue();
    await drain({ later: true });
    expect(got().filter((id) => id === 1000)).toHaveLength(1);
    expect(panel()).toContain("<b>10 people</b>");
});

test("a deleted message ends it instead of failing for everyone", async () => {
    await crowd(60);
    respond(
        "copyMessage",
        refuse(400, "Bad Request: message to copy not found"),
    );
    await tap("cast:send:5");
    await drain({ later: true });
    expect(got().length).toBeLessThanOrEqual(20);
    expect(panel()).toContain("can't copy");
});
