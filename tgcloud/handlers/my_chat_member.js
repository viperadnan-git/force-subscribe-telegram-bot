import { isShutOut } from "../lib/access.js";
import { noteProtected } from "../lib/health.js";
import { enqueue } from "../lib/queue.js";
import { isAdmin, isPresent, protectedProblem } from "../lib/shared/rights.js";
import * as store from "../lib/store.js";

export default async function ({ chat, from, new_chat_member: self }) {
    if (chat.type === "private") return store.saveUser(from, isPresent(self));

    const [mine, required] = await Promise.all([
        store.getProtected(chat.id),
        store.getRequired(chat.id),
    ]);
    // The update itself says what is wrong, even once the bot is out.
    if (mine)
        await noteProtected(
            chat.id,
            protectedProblem(self, { ...mine, type: chat.type }),
        );
    if (required) await enqueue("recheck", [{ chatId: chat.id }]);
    // Made an admin from the group itself: list it for whoever did that. A
    // channel is as likely one to join, so those are added in the app.
    if (
        !mine &&
        chat.type !== "channel" &&
        isAdmin(self) &&
        !(await isShutOut(from.id))
    )
        await enqueue("added", [{ userId: from.id, chatId: chat.id }]);
}
