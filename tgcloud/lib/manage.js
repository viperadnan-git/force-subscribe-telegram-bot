import { api } from "sdk";
import { access } from "./access.js";
import { selfIn } from "./app.js";
import { parseChatRef } from "./chatparse.js";
import { kindOf } from "./chats.js";
import { isLostAccess, isNotMember, Refusal } from "./errors.js";
import { lift } from "./gate.js";
import {
    checkGuard,
    checkProtected,
    inviteLink,
    joinLinkFor,
    noteProtected,
} from "./health.js";
import { queuePhoto } from "./photos.js";
import { enqueue } from "./queue.js";
import {
    isAdmin,
    isPresent,
    MAX_REQUIRED,
    PROBLEMS,
    protectedProblem,
} from "./shared/rights.js";
import { personName } from "./shared/text.js";
import * as store from "./store.js";

// Everything that reads or changes a chat's settings. The app and the commands
// both come through here, and every function asks Telegram first whether this
// person is an admin there.

async function isAdminOf(userId, chatId) {
    try {
        return isAdmin(
            await api.getChatMember({ chat_id: chatId, user_id: userId }),
        );
    } catch (error) {
        if (isNotMember(error)) return false;
        if (isLostAccess(error))
            throw new Refusal(
                "I can't see that chat. Add me there as an admin, then try again.",
                "NO_ACCESS",
            );
        throw error;
    }
}

async function requireAdmin(userId, chatId) {
    if (await isAdminOf(userId, chatId)) return;
    await store.removeManager(userId, chatId);
    throw new Refusal("Only an admin of that chat can do this.", "NOT_ADMIN");
}

async function requireServed(userId) {
    const { owner, private: locked } = await access();
    if (locked && owner !== userId)
        throw new Refusal("This bot is private.", "PRIVATE");
}

/** The chat, for one of its admins. */
async function own(userId, chatId) {
    await requireAdmin(userId, chatId);
    await requireServed(userId);
    const chat = await store.getProtected(chatId);
    if (!chat)
        throw new Refusal("I don't look after that chat yet.", "NOT_FOUND");
    return chat;
}

/** Like `own`, but when the bot is out and nobody's rights can be read,
 * whoever has the chat on their list may still see why, or remove it. */
async function ownOrLost(userId, chatId) {
    try {
        return await own(userId, chatId);
    } catch (error) {
        if (
            error.code !== "NO_ACCESS" ||
            !(await store.isManager(userId, chatId))
        )
            throw error;
        const chat = await store.getProtected(chatId);
        if (!chat) throw error;
        await noteProtected(chatId, "removed");
        return { ...chat, problem: "removed" };
    }
}

/** A chat as the app and the commands show it. */
async function view(chatId) {
    const chat = await store.getProtected(chatId);
    if (!chat)
        throw new Refusal("I don't look after that chat yet.", "NOT_FOUND");
    return { ...chat, muted: await store.countMutes(chatId) };
}

/** Reads a chat, and looks in the background at what Telegram may have changed
 * since: names, links and the bot's rights. */
export async function look(userId, { chatId }) {
    const chat = await ownOrLost(userId, chatId);
    if (chat.problem !== "removed") {
        await store.addManager(userId, chatId);
        // Now, so the page never shows a problem that was just put right.
        await Promise.all([
            checkProtected(chat),
            checkGuard(chatId).catch((error) => {
                if (!isLostAccess(error)) throw error;
            }),
        ]);
        await enqueue(
            "recheck",
            [chatId, ...chat.required.map((r) => r.chatId)].map((id) => ({
                chatId: id,
            })),
            { priority: 1 },
        );
    }
    return { chat: await view(chatId) };
}

/** Starts looking after a chat, for one of its admins. */
export async function add(userId, { chatId }) {
    await requireAdmin(userId, chatId);
    await requireServed(userId);
    const chat = await api.getChat({ chat_id: chatId });
    if (chat.type === "private")
        throw new Refusal("That is not a group or channel.", "BAD_INPUT");
    await store.addProtected(chat, userId);
    await queuePhoto(chat);
    await checkProtected(await store.getProtected(chatId));
    return { chat: await view(chatId) };
}

/** Saves the settings that `patch` names. `version`: of the chat as it was
 * loaded; a stale one is refused. */
export async function save(userId, { chatId, version, patch }) {
    const chat = await own(userId, chatId);
    if (version !== chat.version) throw conflict();
    const next = { ...chat };
    for (const key of ["enabled", "requests", "onJoin"])
        if (typeof patch?.[key] === "boolean") next[key] = patch[key];
    if (patch?.action !== undefined) {
        if (patch.action !== "delete" && patch.action !== "mute")
            throw new Refusal("Choose Delete or Mute.", "BAD_INPUT");
        next.action = patch.action;
    }

    const self = await selfIn(chatId);
    const problem = protectedProblem(self, next);
    const changed =
        next.action !== chat.action || (next.requests && !chat.requests);
    if (changed && problem) throw new Refusal(PROBLEMS[problem], "NO_RIGHTS");
    // The same link as before, unless someone revoked it.
    if (next.requests && !chat.requests) {
        next.joinLink = await joinLinkFor(chatId, chat.joinLink);
        if (!next.joinLink) throw new Refusal(PROBLEMS.no_invite, "NO_RIGHTS");
    }
    if (!(await store.saveProtected(chatId, version, next))) throw conflict();
    await noteProtected(chatId, problem);
    // Nobody may stay muted by a rule that no longer applies.
    if (!next.enabled || next.action !== "mute")
        await enqueue("release", [{ chatId }]);
    return { chat: await view(chatId) };
}

const conflict = () =>
    new Refusal(
        "Someone changed these settings just now. Look again, then make your change.",
        "CONFLICT",
    );

/** Stops looking after a chat, and lifts what the bot did there. */
export async function remove(userId, { chatId }) {
    try {
        await ownOrLost(userId, chatId);
    } catch (error) {
        if (error.code !== "NOT_FOUND") throw error; // removed already
    }
    await forgetChat(chatId);
    return { removed: true };
}

/** Call before the rows go: they are all that remembers the links. */
const revoke = (links) =>
    enqueue(
        "call",
        links.map(({ chatId, link }) => ({
            method: "revokeChatInviteLink",
            params: { chat_id: chatId, invite_link: link },
        })),
    );

export async function forgetChat(chatId) {
    const link = (await store.getProtected(chatId))?.joinLink;
    const links = await store.linksOnlyFor(chatId);
    if (link) links.push({ chatId, link });
    await revoke(links);
    await store.removeProtected(chatId);
    await enqueue("release", [{ chatId }]);
}

/** A chat by its id, or by whatever someone typed. */
async function find(ref) {
    const parsed = parseChatRef(ref);
    if (!parsed.ok) throw new Refusal(parsed.error, "BAD_INPUT");
    const { kind, id, username } = parsed.ref;
    let chat;
    try {
        chat = await api.getChat({
            chat_id: kind === "id" ? id : `@${username}`,
        });
    } catch (error) {
        if (isLostAccess(error))
            throw new Refusal(
                "I can't find that chat. Check the name, and add me there as an admin.",
                "NO_ACCESS",
            );
        throw error;
    }
    if (chat.type === "private")
        throw new Refusal("That is not a group or channel.", "BAD_INPUT");
    return chat;
}

/** For a chat that was typed: what it is, if this person is an admin there. */
export async function resolve(userId, { ref }) {
    await requireServed(userId);
    const chat = await find(ref);
    await requireAdmin(userId, chat.id);
    return { found: { chatId: chat.id, title: chat.title, type: chat.type } };
}

/** Asks people to join one more chat. Adding one again gives it a new link if
 * the old one was revoked. */
export async function addRequired(userId, { chatId, ref }) {
    const chat = await own(userId, chatId);
    const found = await find(ref);
    if (found.id === chatId)
        throw new Refusal(
            "That is the chat itself. Choose another one.",
            "BAD_INPUT",
        );
    if (
        chat.required.length >= MAX_REQUIRED &&
        !chat.required.some((r) => r.chatId === found.id)
    )
        throw new Refusal(
            `I can ask people to join up to ${MAX_REQUIRED} chats.`,
            "TOO_MANY",
        );
    // Or anyone could send their members to somebody else's chat.
    if (!(await isAdminOf(userId, found.id)))
        throw new Refusal(
            `You have to be an admin of ${found.title} too.`,
            "NOT_ADMIN_THERE",
        );
    if (!isAdmin(await selfIn(found.id)))
        throw new Refusal(
            `Make me an admin of ${found.title} first, so I can see who has joined.`,
            "NO_RIGHTS",
        );
    const known = await store.getRequired(found.id);
    let link = known?.link ?? null;
    if (!found.username) {
        link = await inviteLink(found.id, link);
        if (!link)
            throw new Refusal(
                `${found.title} is private, so I need the right to add people there.`,
                "NO_RIGHTS",
            );
    }
    await store.addRequired(chatId, found, link);
    await queuePhoto(found);
    return { chat: await view(chatId), added: found.title };
}

export async function dropRequired(userId, { chatId, requiredId }) {
    await own(userId, chatId);
    await revoke(await store.linksOnlyFor(chatId, requiredId));
    await store.removeRequired(chatId, requiredId);
    await enqueue("release", [{ chatId }]);
    return { chat: await view(chatId) };
}

/** The required chat someone typed, which the bot may have lost. */
export async function requiredByRef(userId, chatId, ref) {
    const chat = await own(userId, chatId);
    const parsed = parseChatRef(ref);
    if (!parsed.ok) throw new Refusal(parsed.error, "BAD_INPUT");
    const { id, username } = parsed.ref;
    const found = chat.required.find(
        (r) =>
            r.chatId === id ||
            (username && r.username?.toLowerCase() === username.toLowerCase()),
    );
    if (!found)
        throw new Refusal(
            `This ${kindOf(chat)} does not ask for that chat.`,
            "NOT_FOUND",
        );
    return found;
}

const PEOPLE = 50;

/** Who is muted or allowed. Someone who is neither is found by their exact
 * @username or ID. */
export async function people(userId, { chatId, search = "" }) {
    await own(userId, chatId);
    const text = String(search).trim().toLowerCase().slice(0, 64);
    const rows = await store.peopleIn(chatId, text, PEOPLE + 1);
    const found = rows.slice(0, PEOPLE);
    const known = new Set(found.map((person) => person.userId));
    for (const person of await strangers(chatId, text))
        if (!known.has(person.userId)) found.unshift(person);
    return { people: found, more: rows.length > PEOPLE };
}

async function strangers(chatId, text) {
    let ids = [];
    if (/^\d{1,15}$/.test(text)) ids = [Number(text)];
    else if (/^@?[a-z]\w{3,31}$/.test(text))
        ids = await store.usersNamed(text.replace("@", ""));
    const members = await Promise.all(
        ids.map((id) =>
            api
                .getChatMember({ chat_id: chatId, user_id: id })
                .catch(() => null),
        ),
    );
    const users = members
        .filter((m) => isPresent(m) && !isAdmin(m) && !m.user.is_bot)
        .map((m) => m.user);
    for (const user of users) await store.saveUser(user);
    return users.map((user) => ({
        userId: user.id,
        name: personName(user),
        username: user.username ?? null,
        muted: false,
        allowed: false,
    }));
}

const cannotLift = (error) => {
    if (!isLostAccess(error)) throw error;
    throw new Refusal(PROBLEMS.no_mute, "NO_RIGHTS");
};

/** Lets someone post without joining, or stops doing that. */
export async function setAllowed(userId, { chatId, personId, on }) {
    await own(userId, chatId);
    if (!on) {
        await store.disallow(chatId, personId);
        return { muted: await store.countMutes(chatId) };
    }
    // First, or their next post could mute them again.
    await store.allow(chatId, personId);
    await lift(chatId, personId).catch(cannotLift);
    return { muted: await store.countMutes(chatId) };
}

/** `personId`: one of them, or everyone the bot muted there. */
export async function unmute(userId, { chatId, personId }) {
    await own(userId, chatId);
    if (personId === undefined) await enqueue("release", [{ chatId }]);
    else await lift(chatId, personId).catch(cannotLift);
    return { muted: await store.countMutes(chatId) };
}

/** The `verify` job: takes chats off someone's list where they are no admin
 * any more. */
export async function verifyList({ userId }) {
    for (const { chatId, problem } of await store.listFor(userId))
        if (problem !== "removed")
            await requireAdmin(userId, chatId).catch((error) => {
                if (!(error instanceof Refusal)) throw error;
            });
}
