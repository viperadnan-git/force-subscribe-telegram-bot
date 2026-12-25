import { expect, test } from "bun:test";
import endpoint from "../tgcloud/endpoints/joinState.js";
import { getWaiting } from "../tgcloud/lib/join.js";
import { savePhoto } from "../tgcloud/lib/store.js";
import {
    CHANNEL,
    CHATS,
    GROUP,
    op,
    press,
    protect,
    put,
    refuse,
    respond,
    sent,
    setup,
    USER,
    update,
} from "./helpers/bot.js";

setup();
const LINK = "https://t.me/+abc";
const asks = (over) =>
    update("chat_join_request", {
        chat: CHATS.get(GROUP),
        from: { id: USER, first_name: "Ann" },
        user_chat_id: 55,
        ...over,
    });
const joins = () => {
    put(CHANNEL, USER, "member");
    return update("chat_member", {
        chat: CHATS.get(CHANNEL),
        from: { id: USER },
        new_chat_member: { status: "member", user: { id: USER } },
    });
};
const ready = async () => {
    await protect({ requests: true, joinLink: LINK });
    respond("approveChatJoinRequest", true);
    respond("answerChatJoinRequestQuery", true);
    respond("sendChatJoinRequestWebApp", true);
};

test("leaves requests alone unless switched on", async () => {
    await protect();
    respond("answerChatJoinRequestQuery", true);
    await asks();
    expect(sent("sendMessage")).toEqual([]);
    await asks({ query_id: "Q" });
    expect(sent("answerChatJoinRequestQuery")[0].result).toBe("queue");
});

test("lets members straight in", async () => {
    await ready();
    put(CHANNEL, USER, "member");
    await asks();
    expect(sent("approveChatJoinRequest")).toEqual([
        { chat_id: GROUP, user_id: USER },
    ]);
});

test("approves once joined, and ends with a button into the chat", async () => {
    await ready();
    await asks();
    expect(sent("sendMessage")[0].chat_id).toBe(55);
    expect(sent("approveChatJoinRequest")).toEqual([]);
    await joins();
    expect(sent("approveChatJoinRequest")).toHaveLength(1);
    expect(
        sent("editMessageText")[0].reply_markup.inline_keyboard[0][0].url,
    ).toBe(LINK);
});

test("the button approves too, but only after joining", async () => {
    await ready();
    await asks();
    await update("callback_query", press(`enter:${GROUP}`));
    expect(sent("approveChatJoinRequest")).toEqual([]);
    put(CHANNEL, USER, "member");
    await update("callback_query", press(`enter:${GROUP}`));
    expect(sent("approveChatJoinRequest")).toHaveLength(1);
});

test("as the chat's guard, shows the page and approves from it", async () => {
    await ready();
    await savePhoto(GROUP, "p", "data:image/jpeg;base64,eA==");
    await asks({ query_id: "Q" });
    expect(sent("sendChatJoinRequestWebApp")[0].web_app_url).toEndWith(
        `/join/${GROUP}`,
    );
    const ctx = { initData: { user: { id: USER } } };
    expect(await endpoint({ chatId: GROUP }, ctx)).toMatchObject({
        done: false,
        photo: "data:image/jpeg;base64,eA==",
        required: [{ title: "News" }],
    });
    expect(await op(USER, "enter", { chatId: GROUP })).toEqual({
        state: "missing",
        missing: [CHANNEL],
    });
    put(CHANNEL, USER, "member");
    expect((await op(USER, "enter", { chatId: GROUP })).state).toBe("in");
    expect(sent("answerChatJoinRequestQuery")).toEqual([
        { chat_join_request_query_id: "Q", result: "approve" },
    ]);
    expect((await endpoint({ chatId: GROUP }, ctx)).done).toBe(true);
});

test("an expired query falls back to the request itself", async () => {
    await ready();
    await asks({ query_id: "Q" });
    respond(
        "answerChatJoinRequestQuery",
        refuse(400, "Bad Request: query is too old"),
    );
    await joins();
    expect(sent("approveChatJoinRequest")).toHaveLength(1);
    expect(await getWaiting(GROUP, USER)).toEqual({ done: true });
});

test("a request an admin declined ends quietly", async () => {
    put(GROUP, USER, "left");
    await ready();
    await asks();
    respond(
        "approveChatJoinRequest",
        refuse(400, "Bad Request: HIDE_REQUESTER_MISSING"),
    );
    await joins();
    expect(await getWaiting(GROUP, USER)).toBeNull();
});

test("the page tells strangers nothing", async () => {
    await ready();
    await expect(
        endpoint({ chatId: GROUP }, { initData: { user: { id: 99 } } }),
    ).rejects.toMatchObject({ parameters: { code: "CLOSED" } });
});
