import { api } from "sdk";
import { me } from "../lib/app.js";
import { isActive } from "../lib/chats.js";
import { parseCommand } from "../lib/commands.js";
import { isAnonymousAdmin, isPost, slim } from "../lib/gate.js";
import { knownFine } from "../lib/members.js";
import { claim, findToken } from "../lib/owner.js";
import { enqueue } from "../lib/queue.js";
import * as store from "../lib/store.js";

// A handler lives for seconds, so it reads only the database and kv. Whatever
// asks Telegram is a job.
export default async function (message) {
    const { chat } = message;
    if (chat.type === "private") return privately(message);

    // Told in the old group and in the new one; either is enough.
    if (message.migrate_to_chat_id)
        return store.migrate(chat.id, message.migrate_to_chat_id);
    if (message.migrate_from_chat_id)
        return store.migrate(message.migrate_from_chat_id, chat.id);
    if (
        message.new_chat_title ||
        message.new_chat_photo ||
        message.delete_chat_photo
    )
        return enqueue("recheck", [{ chatId: chat.id }], { priority: 1 });

    const command = await commandIn(message);
    // An anonymous admin is never stopped, and cannot be known.
    if (isAnonymousAdmin(message))
        return command && enqueue("command", [{ ...command, anonymous: true }]);
    // Nobody else saw it, so there is nothing to check.
    if (command?.ephemeralId)
        return enqueue("command", [command], { priority: -1 });
    if (!isPost(message)) return;

    const guarded = await store.getProtected(chat.id);
    const fine =
        !isActive(guarded) ||
        (!message.sender_chat && (await knownFine(guarded, message.from.id)));
    // The check comes first, or a command would be a way to post past it.
    if (!fine) await enqueue("post", [{ ...slim(message), command }]);
    else if (command) await enqueue("command", [command]);
}

async function commandIn(message) {
    if (!message.text?.startsWith("/")) return undefined;
    const command = parseCommand(message.text, (await me()).username);
    if (command?.name !== "fsub") return undefined;
    return {
        ...command,
        userId: message.from?.id,
        chatId: message.chat.id,
        threadId: message.is_topic_message
            ? message.message_thread_id
            : undefined,
        messageId: message.message_id,
        ephemeralId: message.ephemeral_message_id,
        inGroup: true,
        reply: message.reply_to_message?.from?.id,
    };
}

async function privately(message) {
    const { chat, from } = message;
    await store.saveUser(from, true);
    if (message.chat_shared) {
        const { chat_id: chatId, title } = message.chat_shared;
        return enqueue("shared", [{ userId: from.id, chatId, title }], {
            priority: -1,
        });
    }
    const token = findToken(message.text);
    const command = parseCommand(message.text, (await me()).username);
    if (command?.name === "claim")
        return api.sendMessage({
            chat_id: chat.id,
            text: await claim(message, token),
            parse_mode: "HTML",
        });
    // Anything that is no command may be the text of a broadcast.
    if (command && !token)
        await enqueue("command", [
            {
                ...command,
                userId: from.id,
                chatId: chat.id,
                messageId: message.message_id,
                reply: message.reply_to_message?.message_id,
            },
        ]);
}
