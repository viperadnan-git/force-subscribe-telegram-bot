import { served } from "../lib/endpoint.js";
import { photosFor } from "../lib/store.js";

/** `known`: the photo ids the app has, by chat. Answers with what changed. */
export default async function ({ chatIds, known }, ctx) {
    const user = await served(ctx);
    const ids = (Array.isArray(chatIds) ? chatIds : [])
        .filter(Number.isSafeInteger)
        .slice(0, 50);
    const rows = await photosFor(user.id, ids);
    const have = new Set(rows.map((row) => row.chatId));
    return {
        photos: rows.filter((row) => known?.[row.chatId] !== row.id),
        none: ids.filter((id) => !have.has(id)),
    };
}
