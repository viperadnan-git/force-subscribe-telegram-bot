import { expect, test } from "bun:test";
import { cache, kv } from "sdk";
import * as store from "../tgcloud/lib/store.js";
import {
    ADMIN,
    CHANNEL,
    CHATS,
    calls,
    drain,
    GROUP,
    isDue,
    jobs,
    message,
    press,
    protect,
    put,
    RIGHTS,
    refuse,
    respond,
    sent,
    setup,
    USER,
    update,
} from "./helpers/bot.js";

setup();
const post = (over) => update("message", message(over));
const joins = () => put(CHANNEL, USER, "member");

test("deletes the post and tells only its author where to join", async () => {
    await protect();
    await post({ message_id: 50 });
    expect(sent("deleteMessage")).toEqual([{ chat_id: GROUP, message_id: 50 }]);
    const [prompt] = sent("sendMessage");
    expect(prompt.ephemeral_message_parameters).toEqual({
        receiver_user_id: USER,
    });
    expect(prompt.reply_markup.inline_keyboard[0][0].url).toBe(
        "https://t.me/news",
    );
});

test("lets members post, and does not ask Telegram again", async () => {
    await protect();
    joins();
    await post();
    const asked = calls.length;
    await post();
    expect(calls.length).toBe(asked);
    expect(sent("deleteMessage")).toEqual([]);
});

test("asks again once someone left", async () => {
    await protect();
    joins();
    await post();
    put(CHANNEL, USER, "left");
    await update("chat_member", {
        chat: CHATS.get(CHANNEL),
        from: { id: USER },
        old_chat_member: { status: "member", user: { id: USER } },
        new_chat_member: { status: "left", user: { id: USER } },
    });
    await post();
    expect(sent("deleteMessage")).toHaveLength(1);
});

for (const [name, error] of [
    ["Telegram is down", refuse(502, "Bad Gateway")],
    [
        "the bot lost the channel",
        refuse(400, "Bad Request: member list is inaccessible"),
    ],
])
    test(`lets everyone post when ${name}`, async () => {
        await protect();
        put(CHANNEL, USER, error);
        await post();
        expect(sent("deleteMessage")).toEqual([]);
        expect(sent("restrictChatMember")).toEqual([]);
    });

test("leaves admins, allowed people, bots and notices alone", async () => {
    await protect({ action: "mute" });
    await post({ from: { id: ADMIN, first_name: "Boss" } });
    await store.allow(GROUP, USER);
    await post();
    await store.disallow(GROUP, USER);
    await post({ from: { id: 77, is_bot: true, first_name: "Bot" } });
    await post({ text: undefined, new_chat_members: [{ id: USER }] });
    await post({ is_automatic_forward: true });
    await post({ sender_chat: { id: GROUP } });
    expect(sent("sendMessage")).toEqual([]);
    expect(sent("restrictChatMember")).toEqual([]);
});

test("does nothing while switched off, or with nothing to join", async () => {
    await protect({ enabled: false });
    await post();
    await store.removeRequired(GROUP, CHANNEL);
    await store.saveProtected(GROUP, 1, {
        ...(await store.getProtected(GROUP)),
        enabled: true,
    });
    await post();
    expect(calls).toEqual([]);
});

test("a post as another channel is deleted, one as its own is not", async () => {
    await protect();
    CHATS.set(GROUP, { ...CHATS.get(GROUP), linked_chat_id: -1003 });
    const from = { id: 136817688, is_bot: true, first_name: "Channel" };
    await post({ from, sender_chat: { id: -1003 } });
    await post({ from, sender_chat: { id: CHANNEL } });
    expect(sent("deleteMessage")).toEqual([]);
    await post({ from, sender_chat: { id: -1009 } });
    expect(sent("deleteMessage")).toHaveLength(1);
});

test("an album brings up one prompt", async () => {
    await protect();
    for (const message_id of [60, 61, 62]) await post({ message_id });
    expect(sent("deleteMessage")).toHaveLength(3);
    expect(sent("sendMessage")).toHaveLength(1);
});

test("the prompt is public for a while when a private one fails", async () => {
    await protect();
    respond("sendMessage", (params) =>
        params.ephemeral_message_parameters
            ? refuse(400, "Bad Request: USER_NOT_PARTICIPANT")
            : { message_id: 900 },
    );
    await post();
    expect(jobs()).toMatchObject([
        { kind: "call", input: { params: { message_id: 900 } } },
    ]);
    expect(jobs()[0].wait).toBeGreaterThan(50);
    await drain({ later: true });
    expect(sent("deleteMessage").at(-1).message_id).toBe(900);
});

test("the prompt stays in its topic", async () => {
    await protect();
    await post({ is_topic_message: true, message_thread_id: 12 });
    expect(sent("sendMessage")[0].message_thread_id).toBe(12);
});

test("mutes, then unmutes by itself after joining", async () => {
    await protect({ action: "mute" });
    await post();
    const [mute] = sent("restrictChatMember");
    expect(mute.permissions).toEqual({ can_send_messages: false });
    const { promptId } = await store.getMute(GROUP, USER);
    expect(promptId).toBeGreaterThan(0);

    joins();
    await update("chat_member", {
        chat: CHATS.get(CHANNEL),
        from: { id: USER },
        old_chat_member: { status: "left", user: { id: USER } },
        new_chat_member: { status: "member", user: { id: USER } },
    });
    expect(sent("restrictChatMember")[1].permissions.can_send_polls).toBe(true);
    expect(await store.getMute(GROUP, USER)).toBeFalsy();
    expect(sent("deleteMessage").at(-1).message_id).toBe(promptId);
});

const moves = (from, to) => {
    put(GROUP, USER, to);
    const user = { id: USER, first_name: "Ann" };
    return update("chat_member", {
        chat: CHATS.get(GROUP),
        from: user,
        old_chat_member: { status: from, user },
        new_chat_member: { status: to, user },
    });
};

test("checks people on arrival only where that is on", async () => {
    await protect({ action: "mute" });
    await moves("left", "member");
    expect(sent("sendMessage")).toEqual([]);
});

test("mutes on arrival, and lets whoever joined be", async () => {
    await protect({ action: "mute", onJoin: true });
    await moves("left", "member");
    expect(sent("restrictChatMember")).toHaveLength(1);
    const [prompt] = sent("sendMessage");
    expect(prompt.text).toContain("You are muted until then");
    expect(prompt.reply_parameters).toBeUndefined();
    expect(prompt.ephemeral_message_parameters).toBeUndefined();

    const { promptId } = await store.getMute(GROUP, USER);
    await moves("member", "left");
    expect(sent("deleteMessage").at(-1).message_id).toBe(promptId);
    joins();
    await moves("left", "member");
    expect(sent("sendMessage")).toHaveLength(1);
    expect(await store.getMute(GROUP, USER)).toBeFalsy();
});

test("someone who comes back muted is shown the way out again", async () => {
    await protect({ action: "mute" });
    await post();
    await moves("restricted", "left");
    put(GROUP, USER, { status: "restricted", is_member: true });
    await update("chat_member", {
        chat: CHATS.get(GROUP),
        from: { id: USER },
        old_chat_member: { status: "left", user: { id: USER } },
        new_chat_member: {
            status: "restricted",
            is_member: true,
            user: { id: USER, first_name: "Ann" },
        },
    });
    expect(sent("sendMessage")).toHaveLength(2);
    expect((await store.getMute(GROUP, USER)).promptId).toBeGreaterThan(0);
});

test("where posts are deleted, an arrival is only told, in private", async () => {
    await protect({ onJoin: true });
    await moves("left", "member");
    expect(sent("restrictChatMember")).toEqual([]);
    expect(sent("sendMessage")).toMatchObject([
        { ephemeral_message_parameters: { receiver_user_id: USER } },
    ]);
    // Told already or not, a post brings it up.
    await post();
    expect(sent("sendMessage")).toHaveLength(2);
});

test("the button unmutes only who has joined", async () => {
    await protect({ action: "mute" });
    await post();
    await update("callback_query", press("joined"));
    expect(sent("answerCallbackQuery")[0]).toMatchObject({
        show_alert: true,
        text: "Not yet. Join News, then tap again.",
    });
    expect(sent("restrictChatMember")).toHaveLength(1);
    joins();
    await update("callback_query", press("joined"));
    expect(sent("answerCallbackQuery")[1].text).toBe("You are unmuted.");
    expect(sent("restrictChatMember")).toHaveLength(2);
});

test("never lifts another admin's mute", async () => {
    await protect({ action: "mute" });
    put(GROUP, USER, {
        status: "restricted",
        is_member: true,
        can_send_messages: false,
    });
    joins();
    await update("callback_query", press("joined"));
    expect(sent("restrictChatMember")).toEqual([]);
    expect(sent("answerCallbackQuery")[0].text).toBe(
        "An admin muted you, so I can't unmute you.",
    );
});

test("a mute an admin takes over is not the bot's any more", async () => {
    await protect({ action: "mute" });
    await post();
    const muted = { user: { id: USER }, can_send_messages: false };
    const change = (after) =>
        update("chat_member", {
            chat: CHATS.get(GROUP),
            from: { id: ADMIN },
            old_chat_member: { ...muted, status: "restricted", until_date: 5 },
            new_chat_member: after,
        });
    // Approving a join leaves the mute as it was.
    await change({ ...muted, status: "restricted", until_date: 5 });
    expect(await store.getMute(GROUP, USER)).toBeTruthy();
    await change({ ...muted, status: "restricted", until_date: 0 });
    expect(await store.getMute(GROUP, USER)).toBeFalsy();
});

test("someone another admin restricted is deleted, not muted", async () => {
    await protect({ action: "mute" });
    put(GROUP, USER, { status: "restricted", is_member: true });
    await post();
    expect(sent("restrictChatMember")).toEqual([]);
    expect(sent("deleteMessage")).toHaveLength(1);
});

test("a refused mute leaves no trace", async () => {
    await protect({ action: "mute" });
    respond(
        "restrictChatMember",
        refuse(400, "Bad Request: not enough rights"),
    );
    put(GROUP, 9, { ...RIGHTS, can_restrict_members: false });
    await post();
    expect(await store.getMute(GROUP, USER)).toBeFalsy();
    expect(sent("deleteMessage")).toHaveLength(1); // the prompt
    expect((await store.getProtected(GROUP)).problem).toBe("no_mute");
});

test("a mute that got no answer is tried again, with one prompt left", async () => {
    await protect({ action: "mute" });
    let first = true;
    respond("restrictChatMember", () => {
        if (!first) return true;
        first = false;
        return new Error("timed out");
    });
    await post();
    expect(await store.getMute(GROUP, USER)).toBeTruthy();
    await drain({ later: true });
    expect(sent("restrictChatMember")).toHaveLength(2);
    expect(sent("sendMessage")).toHaveLength(2);
    expect(sent("deleteMessage").length).toBeGreaterThan(0);
});

test("whoever joins while being muted is let go", async () => {
    await protect({ action: "mute" });
    respond("restrictChatMember", ({ permissions }) => {
        if (!permissions.can_send_polls) joins();
        return true;
    });
    await post();
    expect(sent("restrictChatMember")).toHaveLength(2);
    expect(await store.getMute(GROUP, USER)).toBeFalsy();
});

test("flood control waits without losing the post", async () => {
    await protect();
    respond(
        "deleteMessage",
        refuse(429, "Too Many Requests", { retry_after: 9 }),
    );
    await post();
    expect(jobs()[0]).toMatchObject({ kind: "post", tries: 0 });
    respond("deleteMessage", true);
    isDue();
    await drain();
    expect(sent("sendMessage")).toHaveLength(1);
});

const flooded = refuse(429, "Too Many Requests", { retry_after: 9 });
const mutes = () =>
    sent("restrictChatMember").map((c) => !c.permissions.can_send_messages);

test("a mute does not wait for a prompt that is held up", async () => {
    await protect({ action: "mute" });
    respond("sendMessage", flooded);
    await post();
    expect(mutes()).toEqual([true]);
    expect(jobs()[0]).toMatchObject({ kind: "post", tries: 0 });
    put(GROUP, USER, {
        status: "restricted",
        is_member: true,
        user: { id: USER },
    });
    respond("sendMessage", { message_id: 70 });
    isDue();
    await drain();
    expect((await store.getMute(GROUP, USER)).promptId).toBe(70);
    expect(jobs()).toEqual([]);
});

test("joining while the prompt is held up unmutes them", async () => {
    await protect({ action: "mute" });
    respond("sendMessage", flooded);
    await post();
    joins();
    await update("chat_member", {
        chat: CHATS.get(CHANNEL),
        from: { id: USER },
        old_chat_member: { status: "left", user: { id: USER } },
        new_chat_member: { status: "member", user: { id: USER } },
    });
    await drain({ later: true });
    expect(mutes()).toEqual([true, false]);
    expect(sent("sendMessage")).toHaveLength(1);
});

test("nobody stays muted when the held up prompt is refused", async () => {
    await protect({ action: "mute" });
    respond("sendMessage", flooded);
    await post();
    put(GROUP, USER, {
        status: "restricted",
        is_member: true,
        user: { id: USER },
    });
    respond("sendMessage", refuse(400, "Bad Request: TOPIC_CLOSED"));
    isDue();
    await drain();
    expect(mutes()).toEqual([true, false]);
    expect(await store.getMute(GROUP, USER)).toBeFalsy();
});

test("a changed username is noticed before anyone is sent there", async () => {
    await protect();
    await cache.delete(`fresh:${CHANNEL}`);
    respond("editChatInviteLink", {});
    CHATS.set(CHANNEL, { ...CHATS.get(CHANNEL), username: "newname" });
    await post();
    expect(sent("sendMessage")[0].reply_markup.inline_keyboard[0][0].url).toBe(
        "https://t.me/newname",
    );
});

test("a private bot stops working in other people's chats", async () => {
    await protect({ action: "mute" });
    await kv.set("access", { owner: 42, private: true });
    await post();
    expect(calls).toEqual([]);
});

test("a command does not get past the check", async () => {
    await protect();
    await post({ text: "/fsub" });
    expect(sent("deleteMessage")).toHaveLength(1);
    expect(sent("sendMessage")).toHaveLength(1);
});
