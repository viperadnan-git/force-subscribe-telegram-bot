import { EndpointError } from "sdk";
import { chatUrl, joinable, kindOf } from "../lib/chats.js";
import { caller } from "../lib/endpoint.js";
import { getWaiting, openUrl } from "../lib/join.js";
import { getProtected, photoUriOf } from "../lib/store.js";

/** What someone sees who asked to join a chat. Only for whoever is waiting
 * there: the links may be private. */
export default async function ({ chatId }, ctx) {
    const user = caller(ctx);
    const [waiting, chat] = Number.isSafeInteger(chatId)
        ? await Promise.all([getWaiting(chatId, user.id), getProtected(chatId)])
        : [];
    if (!waiting || !chat)
        throw new EndpointError(
            "This request is not open any more. Ask to join again.",
            { code: "CLOSED" },
        );
    return {
        chatId,
        title: chat.title,
        photo: await photoUriOf(chatId),
        kind: kindOf(chat),
        done: !!waiting.done,
        url: openUrl(chat),
        required: joinable(chat.required).map((required) => ({
            chatId: required.chatId,
            title: required.title,
            kind: kindOf(required),
            url: chatUrl(required),
        })),
    };
}
