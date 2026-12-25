import { cache } from "sdk";
import { access } from "../lib/access.js";
import { me } from "../lib/app.js";
import { served } from "../lib/endpoint.js";
import { enqueue } from "../lib/queue.js";
import { listFor, saveUser } from "../lib/store.js";

/** What the app opens with. The list is as last known; a job asks Telegram
 * whether each chat still belongs on it, and opening one asks again. */
export default async function (_input, ctx) {
    const user = await served(ctx);
    const [chats, { owner, private: locked }, { username }] = await Promise.all(
        [
            listFor(user.id),
            access(),
            me(),
            saveUser(user, user.allows_write_to_pm ? true : undefined),
        ],
    );
    if (
        chats.length &&
        (await cache.add(`verified:${user.id}`, 1, { ttl: 60 }))
    )
        await enqueue("verify", [{ userId: user.id }], { priority: 1 });
    return { chats, isOwner: owner === user.id, private: locked, username };
}
