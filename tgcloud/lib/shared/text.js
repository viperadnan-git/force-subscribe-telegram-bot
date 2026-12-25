export const escapeHtml = (s) =>
    String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

export const bold = (s) => `<b>${escapeHtml(s)}</b>`;

/** A message: what happened, then what to do about it. Both are HTML. */
export const withHint = (text, hint) => `${text}\n\n<i>${hint}</i>`;

export const personName = (user) =>
    [user.first_name, user.last_name].filter(Boolean).join(" ") ||
    (user.username ? `@${user.username}` : String(user.id));

export const plural = (n, one, many = `${one}s`) =>
    `${n} ${n === 1 ? one : many}`;
