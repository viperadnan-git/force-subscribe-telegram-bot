/** Where a person joins or opens a chat, or null. */
export const chatUrl = ({ username, link }) =>
    username ? `https://t.me/${username}` : (link ?? null);

/** Required chats that people can be sent to. */
export const joinable = (required) =>
    required.filter((chat) => !chat.problem && chatUrl(chat));

/** Whether the bot does anything in a protected chat. */
export const isActive = (chat) =>
    !!chat?.enabled &&
    !chat.paused &&
    !chat.problem &&
    joinable(chat.required).length > 0;

export const kindOf = ({ type }) => (type === "channel" ? "channel" : "group");
