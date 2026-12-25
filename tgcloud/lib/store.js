import { db } from "sdk";
import { access } from "./access.js";
import { personName } from "./shared/text.js";

// Plain SQL, which reads the same on the platform and on the webhook server.

const bool = (row, ...keys) => {
    for (const key of keys) row[key] = !!row[key];
    return row;
};

// --- chats ----------------------------------------------------------------

/** Writes only when something changed. */
export const saveChat = (chat) =>
    db.run(
        `INSERT INTO chats (chat_id, type, title, username)
         VALUES (:id, :type, :title, :username)
         ON CONFLICT (chat_id) DO UPDATE SET type = excluded.type,
             title = excluded.title, username = excluded.username
         WHERE type != excluded.type OR title != excluded.title
             OR username IS NOT excluded.username`,
        {
            ":id": chat.id,
            ":type": chat.type,
            ":title": chat.title ?? String(chat.id),
            ":username": chat.username ?? null,
        },
    );

const REQUIRED = `(SELECT json_group_array(json_object(
        'chatId', x.chat_id, 'type', x.type, 'title', x.title,
        'username', x.username, 'link', x.link, 'problem', x.problem))
    FROM (SELECT c.*, q.link, q.problem FROM requirements r
          JOIN required_chats q ON q.chat_id = r.required_id
          JOIN chats c ON c.chat_id = r.required_id
          WHERE r.chat_id = p.chat_id ORDER BY r.position) x)`;

const PROTECTED = `p.chat_id AS chatId, c.type, c.title, c.username, p.enabled,
    p.action, p.requests, p.join_link AS joinLink, p.on_join AS onJoin,
    p.is_guard AS isGuard, p.version, p.problem,
    ${REQUIRED} AS required`;

const protectedOf = (row) =>
    row &&
    Object.assign(bool(row, "enabled", "requests", "onJoin", "isGuard"), {
        required: JSON.parse(row.required),
    });

/** A protected chat with what it requires, or null. `paused`: the bot is
 * private and this is not its owner's. */
export async function getProtected(chatId) {
    const { owner, private: locked } = await access();
    const row = await db.get(
        `SELECT ${PROTECTED}, EXISTS (SELECT 1 FROM managers m
             WHERE m.user_id = :owner AND m.chat_id = p.chat_id) AS owned
         FROM protected_chats p JOIN chats c ON c.chat_id = p.chat_id
         WHERE p.chat_id = :id`,
        { ":id": chatId, ":owner": owner },
    );
    if (!row) return null;
    const { owned, ...chat } = protectedOf(row);
    return { ...chat, paused: locked && !owned };
}

/** What a user's list shows: names and state only. */
export const listFor = async (userId) =>
    (
        await db.all(
            `SELECT c.chat_id AS chatId, c.type, c.title, c.username,
                 p.enabled, p.action, p.requests, p.on_join AS onJoin,
                 p.problem,
                 (SELECT count(*) FROM requirements r
                  WHERE r.chat_id = p.chat_id) AS required
             FROM managers m
             JOIN protected_chats p ON p.chat_id = m.chat_id
             JOIN chats c ON c.chat_id = m.chat_id
             WHERE m.user_id = :user ORDER BY c.title, c.chat_id`,
            { ":user": userId },
        )
    ).map((row) => bool(row, "enabled", "requests", "onJoin"));

export async function addProtected(chat, userId) {
    await saveChat(chat);
    await db.run(
        "INSERT INTO protected_chats (chat_id) VALUES (:id) ON CONFLICT DO NOTHING",
        { ":id": chat.id },
    );
    await addManager(userId, chat.id);
}

/** False when `version` is not the stored one any more. */
export async function saveProtected(chatId, version, next) {
    const { rowsAffected } = await db.run(
        `UPDATE protected_chats SET enabled = :enabled, action = :action,
             requests = :requests, join_link = :link, on_join = :onJoin,
             version = version + 1
         WHERE chat_id = :id AND version = :version`,
        {
            ":id": chatId,
            ":version": version,
            ":enabled": Number(next.enabled),
            ":action": next.action,
            ":requests": Number(next.requests),
            ":link": next.joinLink,
            ":onJoin": Number(next.onJoin),
        },
    );
    return rowsAffected > 0;
}

/** Only while `old` is still the stored one. */
export const replaceJoinLink = (chatId, old, link) =>
    db.run(
        "UPDATE protected_chats SET join_link = :link WHERE chat_id = :id AND join_link IS :old",
        { ":id": chatId, ":old": old, ":link": link },
    );

export const setGuard = (chatId, on) =>
    db.run(
        "UPDATE protected_chats SET is_guard = :on WHERE chat_id = :id AND is_guard != :on",
        { ":id": chatId, ":on": Number(on) },
    );

/** Its mutes stay until they are lifted. */
export async function removeProtected(chatId) {
    const id = { ":id": chatId };
    for (const table of ["requirements", "managers", "allowed"])
        await db.run(`DELETE FROM ${table} WHERE chat_id = :id`, id);
    await db.run("DELETE FROM protected_chats WHERE chat_id = :id", id);
    await dropOrphans();
}

/** What is wrong before this, or undefined for a chat not on the list.
 * problem_at keeps the time of the first. */
export async function setProtectedProblem(chatId, problem) {
    const row = await db.get(
        "SELECT problem FROM protected_chats WHERE chat_id = :id",
        { ":id": chatId },
    );
    if (row && row.problem !== problem)
        await db.run(
            `UPDATE protected_chats SET problem = :problem,
                 problem_at = CASE WHEN :problem IS NOT NULL
                              THEN coalesce(problem_at, unixepoch()) END
             WHERE chat_id = :id`,
            { ":id": chatId, ":problem": problem },
        );
    return row?.problem;
}

/** Protected chats the bot has been out of for a month. */
export const longGone = async () =>
    (
        await db.all(
            `SELECT chat_id AS id FROM protected_chats
             WHERE problem_at < unixepoch() - 30 * 86400 AND problem = 'removed'
             LIMIT 20`,
        )
    ).map((row) => row.id);

// --- required chats -------------------------------------------------------

export const getRequired = (chatId) =>
    db.get(
        `SELECT c.chat_id AS chatId, c.type, c.title, c.username, q.link,
             q.problem
         FROM required_chats q JOIN chats c ON c.chat_id = q.chat_id
         WHERE q.chat_id = :id`,
        { ":id": chatId },
    );

export async function addRequired(chatId, chat, link) {
    // First: dropOrphans deletes whatever no requirement names.
    await db.run(
        `INSERT INTO requirements (chat_id, required_id, position)
         VALUES (:chat, :required,
                 (SELECT coalesce(max(position), 0) + 1 FROM requirements
                  WHERE chat_id = :chat))
         ON CONFLICT DO NOTHING`,
        { ":chat": chatId, ":required": chat.id },
    );
    await saveChat(chat);
    await saveRequired(chat.id, link, null);
}

/** What was wrong before this. */
export async function saveRequired(chatId, link, problem) {
    const before = await db.get(
        "SELECT problem, link FROM required_chats WHERE chat_id = :id",
        { ":id": chatId },
    );
    if (!before || before.problem !== problem || before.link !== link)
        await db.run(
            `INSERT INTO required_chats (chat_id, link, problem)
             VALUES (:id, :link, :problem)
             ON CONFLICT (chat_id) DO UPDATE SET link = excluded.link,
                 problem = excluded.problem`,
            { ":id": chatId, ":link": link, ":problem": problem },
        );
    return before?.problem ?? null;
}

/** The links to chats that only this one asks for: all, or `requiredId`'s. */
export const linksOnlyFor = (chatId, requiredId = null) =>
    db.all(
        `SELECT q.chat_id AS chatId, q.link FROM requirements r
         JOIN required_chats q ON q.chat_id = r.required_id
         WHERE r.chat_id = :chat AND q.link IS NOT NULL
             AND (:id IS NULL OR r.required_id = :id)
             AND NOT EXISTS (SELECT 1 FROM requirements o
                 WHERE o.required_id = r.required_id AND o.chat_id != :chat)`,
        { ":chat": chatId, ":id": requiredId },
    );

export async function removeRequired(chatId, requiredId) {
    await db.run(
        "DELETE FROM requirements WHERE chat_id = :chat AND required_id = :id",
        { ":chat": chatId, ":id": requiredId },
    );
    await dropOrphans();
}

/** The protected chats that ask for this one. */
export const requiredBy = async (requiredId) =>
    (
        await db.all(
            "SELECT chat_id AS id FROM requirements WHERE required_id = :id LIMIT 200",
            { ":id": requiredId },
        )
    ).map((row) => row.id);

async function dropOrphans() {
    await db.run(
        "DELETE FROM required_chats WHERE chat_id NOT IN (SELECT required_id FROM requirements)",
    );
    await db.run(
        `DELETE FROM chats WHERE chat_id NOT IN (SELECT chat_id FROM protected_chats)
             AND chat_id NOT IN (SELECT chat_id FROM required_chats)`,
    );
    await db.run(
        "DELETE FROM photos WHERE chat_id NOT IN (SELECT chat_id FROM chats)",
    );
}

/** A group that became a supergroup has a new id. Harmless to run twice. */
export async function migrate(from, to) {
    const ids = { ":from": from, ":to": to };
    for (const [table, column] of [
        ["protected_chats", "chat_id"],
        ["required_chats", "chat_id"],
        ["requirements", "chat_id"],
        ["requirements", "required_id"],
        ["managers", "chat_id"],
        ["allowed", "chat_id"],
        ["photos", "chat_id"],
        ["chats", "chat_id"],
    ])
        await db.run(
            `UPDATE OR REPLACE ${table} SET ${column} = :to WHERE ${column} = :from`,
            ids,
        );
    await db.run("UPDATE chats SET type = 'supergroup' WHERE chat_id = :to", {
        ":to": to,
    });
}

// --- managers -------------------------------------------------------------

export const addManager = (userId, chatId) =>
    db.run(
        "INSERT INTO managers (user_id, chat_id) VALUES (:user, :chat) ON CONFLICT DO NOTHING",
        { ":user": userId, ":chat": chatId },
    );

export const removeManager = (userId, chatId) =>
    db.run("DELETE FROM managers WHERE user_id = :user AND chat_id = :chat", {
        ":user": userId,
        ":chat": chatId,
    });

export const isManager = async (userId, chatId) =>
    !!(await db.get(
        "SELECT 1 FROM managers WHERE user_id = :user AND chat_id = :chat",
        { ":user": userId, ":chat": chatId },
    ));

export const managersOf = async (chatId) =>
    (
        await db.all(
            "SELECT user_id AS id FROM managers WHERE chat_id = :chat LIMIT 10",
            { ":chat": chatId },
        )
    ).map((row) => row.id);

// --- mutes ----------------------------------------------------------------

export const getMute = (chatId, userId) =>
    db.get(
        `SELECT prompt_id AS promptId FROM mutes
         WHERE chat_id = :chat AND user_id = :user`,
        { ":chat": chatId, ":user": userId },
    );

/** Those of `chatIds` where this person is muted. */
export const mutedIn = async (userId, chatIds) =>
    (
        await db.all(
            `SELECT chat_id AS id FROM mutes
             WHERE user_id = :user AND chat_id IN (SELECT value FROM json_each(:ids))`,
            { ":user": userId, ":ids": JSON.stringify(chatIds) },
        )
    ).map((row) => row.id);

/** Keeps the prompt of a mute that is there already. */
export const addMute = (chatId, userId, expiresAt) =>
    db.run(
        `INSERT INTO mutes (chat_id, user_id, created_at, expires_at)
         VALUES (:chat, :user, unixepoch(), :expires)
         ON CONFLICT (chat_id, user_id) DO UPDATE SET expires_at = excluded.expires_at`,
        { ":chat": chatId, ":user": userId, ":expires": expiresAt },
    );

export const setMutePrompt = (chatId, userId, promptId) =>
    db.run(
        "UPDATE mutes SET prompt_id = :prompt WHERE chat_id = :chat AND user_id = :user",
        { ":chat": chatId, ":user": userId, ":prompt": promptId },
    );

/** The mute it was, or undefined. */
export const dropMute = async (chatId, userId) =>
    (
        await db.run(
            `DELETE FROM mutes WHERE chat_id = :chat AND user_id = :user
             RETURNING prompt_id AS promptId`,
            { ":chat": chatId, ":user": userId },
        )
    ).rows[0];

export const countMutes = async (chatId) =>
    (
        await db.get("SELECT count(*) AS n FROM mutes WHERE chat_id = :chat", {
            ":chat": chatId,
        })
    ).n;

export const mutedAfter = async (chatId, userId, limit) =>
    (
        await db.all(
            `SELECT user_id AS id FROM mutes
             WHERE chat_id = :chat AND user_id > :after
             ORDER BY user_id LIMIT :limit`,
            { ":chat": chatId, ":after": userId, ":limit": limit },
        )
    ).map((row) => row.id);

/** Telegram has lifted these by itself. */
export const dropExpiredMutes = () =>
    db.run("DELETE FROM mutes WHERE expires_at < unixepoch()");

// --- allowed people -------------------------------------------------------

export const isAllowed = async (chatId, userId) =>
    !!(await db.get(
        "SELECT 1 FROM allowed WHERE chat_id = :chat AND user_id = :user",
        { ":chat": chatId, ":user": userId },
    ));

export const allow = (chatId, userId) =>
    db.run(
        `INSERT INTO allowed (chat_id, user_id, created_at)
         VALUES (:chat, :user, unixepoch()) ON CONFLICT DO NOTHING`,
        { ":chat": chatId, ":user": userId },
    );

export const disallow = (chatId, userId) =>
    db.run("DELETE FROM allowed WHERE chat_id = :chat AND user_id = :user", {
        ":chat": chatId,
        ":user": userId,
    });

/** Who is muted or allowed in a chat, by name, username or id. */
export const peopleIn = async (chatId, search, limit) =>
    (
        await db.all(
            `SELECT p.user_id AS userId, u.name, u.username,
                 max(p.muted) AS muted, max(p.allowed) AS allowed
             FROM (SELECT user_id, 1 AS muted, 0 AS allowed FROM mutes
                   WHERE chat_id = :chat
                   UNION ALL
                   SELECT user_id, 0, 1 FROM allowed WHERE chat_id = :chat) p
             LEFT JOIN users u ON u.user_id = p.user_id
             WHERE :search = '' OR instr(u.search, :search) > 0
                 OR instr(CAST(p.user_id AS TEXT), :search) > 0
             GROUP BY p.user_id
             ORDER BY allowed, u.search, p.user_id LIMIT :limit`,
            { ":chat": chatId, ":search": search, ":limit": limit },
        )
    ).map((row) => bool(row, "muted", "allowed"));

// --- users ----------------------------------------------------------------

/** `reachable`: true or false when this proves it. Writes only a change. */
export function saveUser(user, reachable) {
    const name = personName(user);
    const username = user.username ?? null;
    return db.run(
        `INSERT INTO users (user_id, name, username, search, handle, reachable)
         VALUES (:id, :name, :username, :search, :handle, coalesce(:reach, 0))
         ON CONFLICT (user_id) DO UPDATE SET name = excluded.name,
             username = excluded.username, search = excluded.search,
             handle = excluded.handle, reachable = coalesce(:reach, reachable)
         WHERE name != excluded.name OR username IS NOT excluded.username
             OR reachable != coalesce(:reach, reachable)`,
        {
            ":id": user.id,
            ":name": name,
            ":username": username,
            ":search":
                `${name} ${username ? `@${username}` : ""}`.toLowerCase(),
            ":handle": username?.toLowerCase() ?? null,
            ":reach": reachable === undefined ? null : Number(reachable),
        },
    );
}

export const setUnreachable = (userId) =>
    db.run("UPDATE users SET reachable = 0 WHERE user_id = :id", {
        ":id": userId,
    });

export const getUser = (userId) =>
    db.get(
        `SELECT user_id AS userId, name, username, reachable FROM users
         WHERE user_id = :id`,
        { ":id": userId },
    );

/** Names change hands, so there can be more than one. */
export const usersNamed = async (username) =>
    (
        await db.all(
            "SELECT user_id AS id FROM users WHERE handle = :handle LIMIT 5",
            { ":handle": username.toLowerCase() },
        )
    ).map((row) => row.id);

export const countReachable = async (exceptId) =>
    (
        await db.get(
            `SELECT count(*) AS n FROM users INDEXED BY idx_users_reachable
             WHERE reachable = 1 AND user_id != :except`,
            { ":except": exceptId },
        )
    ).n;

export const reachableAfter = async (userId, exceptId, limit) =>
    (
        await db.all(
            `SELECT user_id AS id FROM users INDEXED BY idx_users_reachable
             WHERE reachable = 1 AND user_id > :after AND user_id != :except
             ORDER BY user_id LIMIT :limit`,
            { ":after": userId, ":except": exceptId, ":limit": limit },
        )
    ).map((row) => row.id);

// --- photos ---------------------------------------------------------------

export const photoIdOf = async (chatId) =>
    (
        await db.get(
            "SELECT photo_id AS id FROM photos WHERE chat_id = :chat",
            { ":chat": chatId },
        )
    )?.id;

export const photoUriOf = async (chatId) =>
    (
        await db.get("SELECT uri FROM photos WHERE chat_id = :chat", {
            ":chat": chatId,
        })
    )?.uri ?? null;

export const savePhoto = (chatId, photoId, uri) =>
    db.run(
        "INSERT OR REPLACE INTO photos (chat_id, photo_id, uri) VALUES (:chat, :id, :uri)",
        { ":chat": chatId, ":id": photoId, ":uri": uri },
    );

export const dropPhoto = (chatId) =>
    db.run("DELETE FROM photos WHERE chat_id = :chat", { ":chat": chatId });

/** Only the photos of chats this user may see: on their list, or required by
 * one that is. */
export const photosFor = (userId, chatIds) =>
    db.all(
        `SELECT p.chat_id AS chatId, p.photo_id AS id, p.uri FROM photos p
         WHERE p.chat_id IN (SELECT value FROM json_each(:ids))
           AND (EXISTS (SELECT 1 FROM managers m WHERE m.user_id = :user
                        AND m.chat_id = p.chat_id)
             OR EXISTS (SELECT 1 FROM requirements r
                        JOIN managers m ON m.chat_id = r.chat_id
                        WHERE r.required_id = p.chat_id AND m.user_id = :user))`,
        { ":user": userId, ":ids": JSON.stringify(chatIds) },
    );

/** Protected chats that mute, and that a private bot does not serve. */
export const pausedAfter = async (chatId, owner, limit) =>
    (
        await db.all(
            `SELECT p.chat_id AS id FROM protected_chats p
             WHERE p.chat_id > :after AND p.action = 'mute'
               AND NOT EXISTS (SELECT 1 FROM managers m
                               WHERE m.user_id = :owner AND m.chat_id = p.chat_id)
             ORDER BY p.chat_id LIMIT :limit`,
            { ":after": chatId, ":owner": owner, ":limit": limit },
        )
    ).map((row) => row.id);
