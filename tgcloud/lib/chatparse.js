// Chat references people type: ids, @usernames, t.me links. Pure, so the
// offline checks cover it.

const HOSTS = new Set(["t.me", "telegram.me", "telegram.dog"]);
const USERNAME = /^[A-Za-z][A-Za-z0-9_]{3,31}$/;
// t.me paths that are Telegram features, not chats.
const SERVICE = new Set([
    "addemoji",
    "addlist",
    "addstickers",
    "addtheme",
    "confirmphone",
    "contact",
    "giftcode",
    "invoice",
    "login",
    "proxy",
    "setlanguage",
    "share",
    "socks",
]);
const ANY_REF = "Use an ID, an @username or a t.me link.";
const NOT_AN_ID = {
    ok: false,
    error: "That is not a chat ID.",
};
const NOT_A_CHAT = {
    ok: false,
    error: "That link does not point to a chat. Use a link to a message in it.",
};

// Channel and supergroup ids are the internal id behind a -100 prefix.
const toChannelId = (internal) => Number(`-100${internal}`);

export function parseChatRef(raw) {
    // Pasted text can carry invisible marks and a typographic minus.
    const input = String(raw ?? "")
        .replace(/[\u200B-\u200F\u2060\uFEFF]/g, "")
        .replace(/^[\u2212\u2013]/, "-")
        .trim();
    if (!input) return { ok: false, error: ANY_REF };

    if (/^-?\d+$/.test(input)) {
        const id = Number(input);
        if (id === 0) return NOT_AN_ID;
        return Number.isSafeInteger(id)
            ? { ok: true, ref: { kind: "id", id } }
            : NOT_AN_ID;
    }

    if (input.startsWith("@")) {
        const username = input.slice(1);
        return USERNAME.test(username)
            ? { ok: true, ref: { kind: "username", username } }
            : {
                  ok: false,
                  error: "That is not a valid username. Check the spelling.",
              };
    }

    if (/^tg:\/\//i.test(input)) return parseAppLink(input);

    if (
        /^(https?:\/\/)?([\w-]+\.)?(t\.me|telegram\.(me|dog))([/?#]|$)/i.test(
            input,
        )
    )
        return parseLink(input);

    return USERNAME.test(input)
        ? { ok: true, ref: { kind: "username", username: input } }
        : { ok: false, error: ANY_REF };
}

// By hand: the runtime has no URL global.
function parseLink(input) {
    const link = /^(?:https?:\/\/)?([^/?#\s]+)([^?#\s]*)/i.exec(input);
    if (!link) return NOT_A_CHAT;

    const host = link[1].replace(/^www\./i, "").toLowerCase();
    // username.t.me
    const sub = /^([^.]+)\.(t\.me|telegram\.(me|dog))$/.exec(host);
    if (sub) return usernameOrNot(sub[1]);
    if (!HOSTS.has(host)) {
        return {
            ok: false,
            error: "That is not a Telegram link. It should start with t.me.",
        };
    }

    const parts = link[2].split("/").filter(Boolean);
    if (parts.length === 0) return NOT_A_CHAT;

    if (parts[0].startsWith("+") || parts[0].toLowerCase() === "joinchat") {
        return {
            ok: false,
            error: "Invite links do not work. Open the chat and copy a link to a message instead.",
        };
    }

    if (parts[0].toLowerCase() === "c") {
        if (!parts[1] || !/^\d+$/.test(parts[1])) {
            return NOT_A_CHAT;
        }
        const id = toChannelId(parts[1]);
        return Number.isSafeInteger(id)
            ? { ok: true, ref: { kind: "id", id } }
            : NOT_A_CHAT;
    }

    const first = parts[0].toLowerCase();
    if (SERVICE.has(first)) return NOT_A_CHAT;
    // t.me/s/<name> is the web preview, t.me/boost/<name> a boost link.
    return usernameOrNot(
        first === "s" || first === "boost" ? parts[1] : parts[0],
    );
}

// tg://resolve?domain=<name> and tg://privatepost?channel=<id>
function parseAppLink(input) {
    const domain = /^tg:\/\/resolve\?(?:[^#]*&)?domain=([^&#]+)/i.exec(input);
    if (domain) return usernameOrNot(domain[1]);
    const channel = /^tg:\/\/privatepost\?(?:[^#]*&)?channel=(\d+)/i.exec(
        input,
    );
    if (channel)
        return { ok: true, ref: { kind: "id", id: toChannelId(channel[1]) } };
    return NOT_A_CHAT;
}

const usernameOrNot = (name) =>
    name && USERNAME.test(name)
        ? { ok: true, ref: { kind: "username", username: name } }
        : NOT_A_CHAT;
