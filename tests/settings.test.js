import { expect, test } from "bun:test";
import bootstrap from "../tgcloud/endpoints/bootstrap.js";
import * as store from "../tgcloud/lib/store.js";
import {
    ADMIN,
    BOT,
    CHANNEL,
    CHATS,
    drain,
    GROUP,
    jobs,
    message,
    op,
    press,
    privately,
    protect,
    put,
    RIGHTS,
    refuse,
    respond,
    sent,
    setup,
    sweep,
    USER,
    update,
} from "./helpers/bot.js";

setup();
const said = () => sent("sendMessage").at(-1).text;
const command = (text, over) =>
    update(
        "message",
        message({ from: { id: ADMIN, first_name: "Boss" }, text, ...over }),
    );
const code = (code) => ({ parameters: { code } });

test("a command sets a group up from nothing", async () => {
    await command("/fsub add @news");
    expect(said()).toContain("People have to join <b>News</b>");
    expect((await store.listFor(ADMIN))[0].chatId).toBe(GROUP);
    await command("/fsub mute");
    expect((await store.getProtected(GROUP)).action).toBe("mute");
    await command("/fsub off");
    expect(said()).toContain("Switched off");
    await command("/fsub remove @news");
    expect((await store.getProtected(GROUP)).required).toEqual([]);
});

test("only the admin sees the answer in a group", async () => {
    await command("/fsub arrivals on");
    expect((await store.getProtected(GROUP)).onJoin).toBe(true);
    expect(sent("sendMessage")[0].ephemeral_message_parameters).toEqual({
        receiver_user_id: ADMIN,
    });
    // Telegram hid the command too, so nothing is there to be checked.
    await command("/fsub", { message_id: 0, ephemeral_message_id: 8 });
    expect(sent("sendMessage")[1]).toMatchObject({
        reply_parameters: { ephemeral_message_id: 8 },
        ephemeral_message_parameters: { receiver_user_id: ADMIN },
    });
});

test("a private answer that fails is given another way", async () => {
    respond("sendMessage", (params) =>
        params.ephemeral_message_parameters
            ? refuse(400, "Bad Request: nope")
            : { message_id: 1 },
    );
    await command("/fsub", { message_id: 44 });
    expect(sent("sendMessage")[1].reply_parameters.message_id).toBe(44);
    expect(sent("sendMessage")[1].ephemeral_message_parameters).toBeUndefined();
});

test("a tap on a private question edits that one", async () => {
    await protect();
    respond("createChatInviteLink", { invite_link: "https://t.me/+new" });
    respond("editChatInviteLink", { is_revoked: false });
    await update(
        "callback_query",
        press(`requests:on:${GROUP}`, {
            from: { id: ADMIN, first_name: "B" },
            message: {
                message_id: 0,
                ephemeral_message_id: 12,
                chat: { id: GROUP, type: "supergroup" },
            },
        }),
    );
    expect(sent("editMessageText")).toEqual([]);
    expect(sent("editEphemeralMessageText")[0]).toMatchObject({
        receiver_user_id: ADMIN,
        ephemeral_message_id: 12,
    });
});

test("a look tells whether the chat made the bot its guard", async () => {
    await protect();
    const look = async () =>
        (await op(ADMIN, "look", { chatId: GROUP })).chat.isGuard;
    expect(await look()).toBe(false);
    CHATS.set(GROUP, { ...CHATS.get(GROUP), guard_bot: { id: BOT } });
    expect(await look()).toBe(true);
});

test("people who are no admins get no answer and change nothing", async () => {
    await command("/fsub off", { from: { id: USER, first_name: "Ann" } });
    expect(sent("sendMessage")).toEqual([]);
    expect(await store.getProtected(GROUP)).toBeNull();
});

test("the same works in private, with the chat named", async () => {
    await update("message", privately(ADMIN, `/fsub ${GROUP} add @news`));
    expect(said()).toContain("News");
    await update("message", privately(USER, `/fsub ${GROUP}`));
    expect(said()).toBe("Only an admin of that chat can do this.");
});

test("join requests are switched only after a yes from an admin", async () => {
    await protect();
    respond("createChatInviteLink", { invite_link: "https://t.me/+new" });
    respond("editChatInviteLink", { is_revoked: false });
    await command("/fsub requests on");
    expect((await store.getProtected(GROUP)).requests).toBe(false);
    const { callback_data } =
        sent("sendMessage")[0].reply_markup.inline_keyboard[0][0];
    await update("callback_query", press(callback_data));
    expect((await store.getProtected(GROUP)).requests).toBe(false);
    const yes = press(callback_data, { from: { id: ADMIN, first_name: "B" } });
    await update("callback_query", yes);
    expect(await store.getProtected(GROUP)).toMatchObject({
        requests: true,
        joinLink: "https://t.me/+new",
    });

    // Off and on again keeps the link people already have.
    const { version } = await store.getProtected(GROUP);
    const save = (v, requests) =>
        op(ADMIN, "save", { chatId: GROUP, version: v, patch: { requests } });
    await save(version, false);
    await save(version + 1, true);
    expect(sent("createChatInviteLink")).toHaveLength(1);
});

test("every op asks Telegram who is an admin", async () => {
    await protect();
    put(GROUP, ADMIN, "member");
    for (const [name, input] of Object.entries({
        look: {},
        save: { version: 1, patch: { enabled: false } },
        remove: {},
        addRequired: { ref: "@news" },
        dropRequired: { requiredId: CHANNEL },
        people: {},
        setAllowed: { personId: USER, on: true },
        unmute: { personId: USER },
        add: { ref: String(GROUP) },
    })) {
        await store.addManager(ADMIN, GROUP);
        await expect(
            op(ADMIN, name, { chatId: GROUP, ...input }),
        ).rejects.toMatchObject(code("NOT_ADMIN"));
        await drain();
    }
    expect((await store.getProtected(GROUP)).enabled).toBe(true);
    expect(await store.listFor(ADMIN)).toEqual([]);
});

test("the app can save every setting", async () => {
    await protect({ action: "mute" });
    respond("createChatInviteLink", { invite_link: "https://t.me/+new" });
    const patch = {
        enabled: false,
        requests: true,
        onJoin: true,
        action: "delete",
    };
    const { chat } = await op(ADMIN, "save", {
        chatId: GROUP,
        version: 1,
        patch,
    });
    expect(chat).toMatchObject(patch);
});

test("a stale save is refused", async () => {
    await protect();
    await expect(
        op(ADMIN, "save", {
            chatId: GROUP,
            version: 0,
            patch: { enabled: false },
        }),
    ).rejects.toMatchObject(code("CONFLICT"));
});

test("a required chat must be one that both can use", async () => {
    await protect();
    const add = (ref) => op(ADMIN, "addRequired", { chatId: GROUP, ref });
    CHATS.set(-1005, { id: -1005, type: "channel", title: "Other" });
    put(-1005, BOT, RIGHTS);
    await expect(add("-1005")).rejects.toMatchObject(code("NOT_ADMIN_THERE"));
    await drain();
    put(-1005, ADMIN, "administrator");
    put(-1005, BOT, "member");
    await expect(add("-1005")).rejects.toMatchObject(code("NO_RIGHTS"));
    await drain();
    put(-1005, BOT, RIGHTS);
    respond("createChatInviteLink", { invite_link: "https://t.me/+x" });
    const { chat } = await add("-1005");
    expect(chat.required[1].link).toBe("https://t.me/+x");
    await expect(add(String(GROUP))).rejects.toMatchObject(code("BAD_INPUT"));
});

test("loosening the rules unmutes everyone", async () => {
    await protect({ action: "mute" });
    for (let id = 100; id < 140; id++)
        await store.addMute(GROUP, id, 9_999_999_999);
    await op(ADMIN, "save", {
        chatId: GROUP,
        version: 1,
        patch: { action: "delete" },
    });
    await drain({ later: true });
    expect(sent("restrictChatMember")).toHaveLength(40);
    expect(await store.countMutes(GROUP)).toBe(0);
});

test("removing a chat unmutes everyone and forgets it", async () => {
    await protect({ action: "mute" });
    await store.addMute(GROUP, USER, 9_999_999_999);
    await op(ADMIN, "remove", { chatId: GROUP });
    await drain({ later: true });
    expect(sent("restrictChatMember")).toHaveLength(1);
    expect(await store.getProtected(GROUP)).toBeNull();
    expect(await store.getRequired(CHANNEL)).toBeFalsy();
});

test("removing a chat revokes the link made for it", async () => {
    const link = "https://t.me/+old";
    await protect({ requests: false, joinLink: link });
    respond("revokeChatInviteLink", { is_revoked: true });
    await op(ADMIN, "remove", { chatId: GROUP });
    await drain({ later: true });
    expect(sent("revokeChatInviteLink")).toEqual([
        { chat_id: GROUP, invite_link: link },
    ]);
});

test("a look replaces the link only if someone revoked it", async () => {
    await protect({ requests: true, joinLink: "https://t.me/+old" });
    let is_revoked = false;
    respond("editChatInviteLink", () => ({ is_revoked }));
    respond("createChatInviteLink", { invite_link: "https://t.me/+new" });
    const look = async () => {
        await op(ADMIN, "look", { chatId: GROUP });
        await drain({ later: true });
        return (await store.getProtected(GROUP)).joinLink;
    };
    expect(await look()).toBe("https://t.me/+old");
    expect(sent("createChatInviteLink")).toEqual([]);
    is_revoked = true;
    expect(await look()).toBe("https://t.me/+new");
    expect(sent("createChatInviteLink")).toMatchObject([
        { chat_id: GROUP, creates_join_request: true },
    ]);
});

test("a required chat's link is revoked when nobody asks for it", async () => {
    const OTHER = -1003;
    const SECRET = { id: -1005, type: "channel", title: "Secret" };
    CHATS.set(OTHER, { id: OTHER, type: "supergroup", title: "Other" });
    CHATS.set(SECRET.id, SECRET);
    put(OTHER, ADMIN, "creator");
    respond("revokeChatInviteLink", { is_revoked: true });
    const link = "https://t.me/+secret";
    const ask = async (chatId) => {
        await store.addProtected(CHATS.get(chatId), ADMIN);
        await store.addRequired(chatId, SECRET, link);
    };
    const drop = async (chatId) => {
        await op(ADMIN, "dropRequired", { chatId, requiredId: SECRET.id });
        await drain({ later: true });
        return sent("revokeChatInviteLink").length;
    };
    await ask(GROUP);
    await ask(OTHER);
    expect(await drop(GROUP)).toBe(0);
    expect(await drop(OTHER)).toBe(1);
    // Removing the chat that asks does the same.
    await ask(GROUP);
    await op(ADMIN, "remove", { chatId: GROUP });
    await drain({ later: true });
    expect(sent("revokeChatInviteLink")).toEqual(
        Array(2).fill({ chat_id: SECRET.id, invite_link: link }),
    );
});

test("a required chat's revoked link is replaced", async () => {
    const SECRET = { id: -1005, type: "channel", title: "Secret" };
    CHATS.set(SECRET.id, SECRET);
    await store.addProtected(CHATS.get(GROUP), ADMIN);
    await store.addRequired(GROUP, SECRET, "https://t.me/+old");
    respond("editChatInviteLink", { is_revoked: true });
    respond("createChatInviteLink", { invite_link: "https://t.me/+new" });
    const look = async (rights) => {
        put(SECRET.id, BOT, { ...RIGHTS, ...rights });
        await op(ADMIN, "look", { chatId: GROUP });
        await drain({ later: true });
        return store.getRequired(SECRET.id);
    };
    // Nothing to check it with, so it stays.
    expect(await look({ can_invite_users: false })).toMatchObject({
        link: "https://t.me/+old",
        problem: null,
    });
    expect((await look()).link).toBe("https://t.me/+new");
});

test("finds people by name, username and id", async () => {
    await protect();
    await store.saveUser({ id: 501, first_name: "Zoë", username: "ZoeZ" });
    await store.saveUser({ id: 502, first_name: "Bob" });
    await store.addMute(GROUP, 501, 9_999_999_999);
    await store.allow(GROUP, 502);
    const find = async (search) =>
        (await op(ADMIN, "people", { chatId: GROUP, search })).people.map(
            (p) => p.userId,
        );
    expect(await find("")).toEqual([501, 502]);
    expect(await find("zoë")).toEqual([501]);
    expect(await find("@zoez")).toEqual([501]);
    expect(await find("502")).toEqual([502]);
    // Neither muted nor allowed: by exact username, or id.
    const ann = { id: USER, first_name: "Ann", username: "Annie" };
    await store.saveUser(ann);
    put(GROUP, USER, { status: "member", user: ann });
    expect(await find("annie")).toEqual([USER]);
    expect(await find("@annie")).toEqual([USER]);
    expect(await find(String(USER))).toContain(USER);
    expect(await find("nobody_here")).toEqual([]);
});

test("allowing someone unmutes them", async () => {
    await protect({ action: "mute" });
    await store.addMute(GROUP, USER, 9_999_999_999);
    const answer = await op(ADMIN, "setAllowed", {
        chatId: GROUP,
        personId: USER,
        on: true,
    });
    expect(answer).toEqual({ muted: 0 });
    expect(await store.isAllowed(GROUP, USER)).toBe(true);
});

test("one alert when the bot loses its rights, none for a hiccup", async () => {
    await protect();
    respond("editChatInviteLink", {});
    const change = async (chatId, self) => {
        put(chatId, BOT, self);
        await update("my_chat_member", {
            chat: CHATS.get(chatId),
            from: { id: ADMIN, first_name: "Boss" },
            new_chat_member: self,
        });
    };
    await change(GROUP, { ...RIGHTS, can_delete_messages: false });
    await change(GROUP, { status: "kicked" });
    await drain({ later: true });
    expect(sent("sendMessage")).toHaveLength(1);
    expect(said()).toContain("not in this chat any more");

    await change(CHANNEL, { status: "left" });
    await change(CHANNEL, RIGHTS);
    await drain({ later: true });
    expect(sent("sendMessage")).toHaveLength(1);
});

test("being made an admin lists the group for whoever did it", async () => {
    await update("my_chat_member", {
        chat: CHATS.get(GROUP),
        from: { id: ADMIN, first_name: "Boss" },
        new_chat_member: RIGHTS,
    });
    expect(await store.listFor(ADMIN)).toHaveLength(1);
});

test("the list drops chats someone is no admin of any more", async () => {
    await protect();
    const ctx = { initData: { user: { id: ADMIN, first_name: "Boss" } } };
    put(GROUP, ADMIN, "member");
    expect((await bootstrap({}, ctx)).chats).toHaveLength(1);
    await drain();
    expect((await bootstrap({}, ctx)).chats).toEqual([]);
});

test("a chat the bot is out of can still be removed by who added it", async () => {
    await protect();
    put(
        GROUP,
        ADMIN,
        refuse(403, "Forbidden: bot was kicked from the supergroup chat"),
    );
    const { chat } = await op(ADMIN, "look", { chatId: GROUP });
    expect(chat.problem).toBe("removed");
    await op(ADMIN, "remove", { chatId: GROUP });
    expect(await store.getProtected(GROUP)).toBeNull();
});

test("a group that became a supergroup keeps everything", async () => {
    await protect();
    await store.allow(GROUP, USER);
    await update(
        "message",
        message({ text: undefined, migrate_to_chat_id: -2000 }),
    );
    expect((await store.getProtected(-2000)).required).toHaveLength(1);
    expect(await store.isAllowed(-2000, USER)).toBe(true);
    expect(await store.getProtected(GROUP)).toBeNull();
});

test("the sweep forgets mutes that ran out", async () => {
    await protect();
    await store.addMute(GROUP, USER, 5);
    await sweep();
    expect(await store.countMutes(GROUP)).toBe(0);
    expect(jobs()).toEqual([]);
});
