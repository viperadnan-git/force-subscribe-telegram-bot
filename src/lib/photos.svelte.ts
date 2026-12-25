import * as api from "./api";
import { slot } from "./store.svelte";

type Photo = { id: string; uri: string };

const store = slot<Record<number, Photo>>("fsub:photos:1", {});
const held = $state<Record<number, Photo>>(store.read());

// Once per launch: a stored picture is shown at once, and still checked.
const asked = new Set<number>();
let queue: number[] = [];

async function flush() {
    const ids = queue.splice(0, 50);
    if (queue.length) queueMicrotask(flush);
    const known = Object.fromEntries(
        ids.filter((id) => held[id]).map((id) => [id, held[id].id]),
    );
    try {
        const { photos, none } = await api.photos(ids, known);
        for (const id of none) {
            delete held[id];
            // The bot may still be fetching it.
            asked.delete(id);
        }
        for (const { chatId, id, uri } of photos) held[chatId] = { id, uri };
        if (photos.length || none.length) store.write(held);
    } catch {
        for (const id of ids) asked.delete(id);
    }
}

export const photoOf = (chatId: number): string | undefined =>
    held[chatId]?.uri;

export function wantPhoto(chatId: number) {
    if (asked.has(chatId)) return;
    asked.add(chatId);
    if (!queue.length) queueMicrotask(flush);
    queue.push(chatId);
}
