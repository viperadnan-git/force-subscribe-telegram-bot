import { index, integer, primaryKey, sql, table, text } from "sdk/db";

// New tables, indexes and nullable or defaulted columns can be added later;
// keys, types and table options cannot change.
// Never strict(): the platform refuses to add a column to such a table.
// No foreign keys: lib/store.js cleans up.
// What is short-lived, and who owns the bot, is in kv.

// Every chat below, whichever part it plays.
export const chats = table("chats", {
    chatId: integer("chat_id").primaryKey(),
    type: text("type").notNull(), // as Telegram names it
    title: text("title").notNull(),
    username: text("username"),
});

export const protectedChats = table(
    "protected_chats",
    {
        chatId: integer("chat_id").primaryKey(),
        enabled: integer("enabled").notNull().default(1),
        action: text("action").notNull().default("delete"), // or 'mute'
        // Approve requests to join, through joinLink.
        requests: integer("requests").notNull().default(0),
        joinLink: text("join_link"),
        // Look at people when they join too, not only when they post.
        onJoin: integer("on_join").notNull().default(0),
        // Telegram asks this bot first about each request to join.
        isGuard: integer("is_guard").notNull().default(0),
        // Goes up with each save: a save names the one it saw.
        version: integer("version").notNull().default(0),
        // A code from lib/shared/rights.js. While set, everyone can post.
        problem: text("problem"),
        problemAt: integer("problem_at"),
    },
    (t) => ({
        problems: index("idx_protected_problem")
            .on(t.problemAt)
            .where(sql`problem_at IS NOT NULL`),
    }),
);

export const requiredChats = table("required_chats", {
    chatId: integer("chat_id").primaryKey(),
    link: text("link"), // null: it has a username
    // While set, nobody is asked to join it.
    problem: text("problem"),
});

// What a protected chat (chat_id) asks people to join.
export const requirements = table(
    "requirements",
    {
        chatId: integer("chat_id").notNull(),
        requiredId: integer("required_id").notNull(),
        position: integer("position").notNull(),
    },
    (t) => ({
        pk: primaryKey({ columns: [t.chatId, t.requiredId] }),
        required: index("idx_requirements_required").on(t.requiredId),
    }),
).withoutRowid();

// Whose list a chat is on. Never proof of a right: Telegram is asked again.
export const managers = table(
    "managers",
    {
        userId: integer("user_id").notNull(),
        chatId: integer("chat_id").notNull(),
    },
    (t) => ({
        pk: primaryKey({ columns: [t.userId, t.chatId] }),
        chat: index("idx_managers_chat").on(t.chatId),
    }),
).withoutRowid();

// Only the mutes this bot made. Telegram lifts one by itself at expiresAt.
export const mutes = table(
    "mutes",
    {
        chatId: integer("chat_id").notNull(),
        userId: integer("user_id").notNull(),
        promptId: integer("prompt_id"),
        createdAt: integer("created_at").notNull(),
        expiresAt: integer("expires_at").notNull(),
    },
    (t) => ({
        pk: primaryKey({ columns: [t.chatId, t.userId] }),
        expires: index("idx_mutes_expires").on(t.expiresAt),
    }),
).withoutRowid();

// Who may post without joining.
export const allowed = table(
    "allowed",
    {
        chatId: integer("chat_id").notNull(),
        userId: integer("user_id").notNull(),
        createdAt: integer("created_at").notNull(),
    },
    (t) => ({ pk: primaryKey({ columns: [t.chatId, t.userId] }) }),
).withoutRowid();

// Everyone the bot has met. The only table that keeps growing.
export const users = table(
    "users",
    {
        userId: integer("user_id").primaryKey(),
        name: text("name").notNull(),
        username: text("username"),
        // Name and username in lower case: SQLite folds English letters only.
        search: text("search").notNull(),
        handle: text("handle"), // username in lower case
        // 1 once they started the bot, 0 again when they block it.
        reachable: integer("reachable").notNull().default(0),
    },
    (t) => ({
        handle: index("idx_users_handle")
            .on(t.handle)
            .where(sql`handle IS NOT NULL`),
        reachable: index("idx_users_reachable")
            .on(t.userId)
            .where(sql`reachable = 1`),
    }),
);

// Telegram Serverless only. Apart from chats, whose rows are read all the time.
export const photos = table("photos", {
    chatId: integer("chat_id").primaryKey(),
    photoId: text("photo_id").notNull(),
    uri: text("uri").notNull(), // data:, ready for the app
});

// Work for tasks/runJobs. A row is deleted once its job is done.
export const jobs = table(
    "jobs",
    {
        id: integer("id").primaryKey(),
        kind: text("kind").notNull(), // a handler in tasks/runJobs.js
        input: text("input").notNull(), // JSON
        priority: integer("priority").notNull().default(0), // lowest first
        tries: integer("tries").notNull().default(0),
        // Runs of this try so far: above 1, an earlier one was killed.
        started: integer("started").notNull().default(0),
        dueAt: integer("due_at").notNull(), // unix seconds
    },
    (t) => ({ due: index("idx_jobs_due").on(t.priority, t.dueAt) }),
);
