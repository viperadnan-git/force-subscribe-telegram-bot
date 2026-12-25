import { api } from "sdk";
import { base64 } from "./base64.js";
import { describe } from "./errors.js";
import { enqueue } from "./queue.js";
import * as store from "./store.js";

// Telegram's small photo is a few KB; anything larger is not one.
const MAX_BYTES = 64_000;

/** `chat` from getChat. Queues a download if its photo changed. The webhook
 * server has no downloads. */
export async function queuePhoto(chat) {
    if (!api.getFileContent) return;
    const id = chat.photo?.small_file_unique_id;
    if (id === (await store.photoIdOf(chat.id))) return;
    if (!id) return store.dropPhoto(chat.id);
    await enqueue(
        "photo",
        [{ chatId: chat.id, id, file: chat.photo.small_file_id }],
        { priority: 2 },
    );
}

/** The `photo` job. A missing picture leaves the initials. */
export async function savePhoto({ chatId, id, file }) {
    try {
        const bytes = await api.getFileContent(file);
        if (bytes.length > MAX_BYTES) return;
        await store.savePhoto(
            chatId,
            id,
            `data:image/jpeg;base64,${base64(bytes)}`,
        );
    } catch (error) {
        console.warn(`photo of ${chatId}: ${describe(error)}`);
    }
}
