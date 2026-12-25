import { enqueue } from "../lib/queue.js";

export default async function (query) {
    if (!query.data || !query.message) return;
    // Someone is looking at a spinning button.
    await enqueue(
        "press",
        [
            {
                queryId: query.id,
                data: query.data,
                userId: query.from.id,
                chatId: query.message.chat.id,
                messageId: query.message.message_id,
                ephemeralId: query.message.ephemeral_message_id,
            },
        ],
        { priority: -1 },
    );
}
