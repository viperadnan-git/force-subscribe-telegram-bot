import { me } from "../lib/app.js";
import { isActive } from "../lib/chats.js";
import { deleteLater, nameOf } from "../lib/gate.js";
import { waitingFor } from "../lib/join.js";
import { forget, forgetAdmin, remember } from "../lib/members.js";
import { enqueue } from "../lib/queue.js";
import { isAdmin, isPresent } from "../lib/shared/rights.js";
import * as store from "../lib/store.js";

const rightsOf = ({ user, status, is_member, ...rights }) =>
    JSON.stringify(Object.entries(rights).sort());

/** Coming back or being approved leaves a mute exactly as it was. */
const stillMuted = (before, after) =>
    before?.status === "restricted" &&
    after.status === "restricted" &&
    rightsOf(before) === rightsOf(after);

export default async function (update) {
    const { chat, from, new_chat_member: member } = update;
    const userId = member.user.id;

    await forgetAdmin(chat.id, userId);
    if (!isAdmin(member)) await store.removeManager(userId, chat.id);

    // Another admin changed what this person may do. That decision stands, and
    // is no longer ours to undo.
    if (
        from.id !== userId &&
        from.id !== (await me()).id &&
        !stillMuted(update.old_chat_member, member)
    ) {
        const mute = await store.dropMute(chat.id, userId);
        if (mute?.promptId) await deleteLater(chat.id, mute.promptId);
    }

    const wasIn = isPresent(update.old_chat_member);
    const isIn = isPresent(member);
    if (wasIn !== isIn && !member.user.is_bot) {
        const mute = await store.getMute(chat.id, userId);
        if (isIn) {
            const guarded = await store.getProtected(chat.id);
            if (isActive(guarded) && (guarded.onJoin || mute))
                await enqueue("arrived", [
                    { chatId: chat.id, from: nameOf(member.user) },
                ]);
        } else if (mute?.promptId) {
            // They are gone, and a new one meets them if they come back.
            await deleteLater(chat.id, mute.promptId);
            await store.setMutePrompt(chat.id, userId, null);
        }
    }

    // From here on: a chat that people are asked to join.
    if (!(await store.getRequired(chat.id))) return;
    if (!isPresent(member)) return forget(chat.id, userId);
    await remember(chat.id, userId);
    if ((await waitingFor(chat.id, userId)).length)
        await enqueue("joined", [{ chatId: chat.id, userId }]);
}
