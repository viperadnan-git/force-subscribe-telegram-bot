import { nameOf } from "../lib/gate.js";
import { enqueue } from "../lib/queue.js";

export default async function ({ chat, from, user_chat_id, query_id }) {
    await enqueue(
        "request",
        [
            {
                chatId: chat.id,
                from: nameOf(from),
                dm: user_chat_id,
                queryId: query_id,
            },
        ],
        // Telegram waits only seconds for the answer to a query.
        { priority: -1 },
    );
}
