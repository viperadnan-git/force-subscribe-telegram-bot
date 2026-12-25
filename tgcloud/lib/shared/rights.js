// What the bot needs in a chat, and what is wrong when it lacks it.

export const MAX_REQUIRED = 8;

export const isPresent = (member) =>
    ["creator", "administrator", "member"].includes(member?.status) ||
    (member?.status === "restricted" && member.is_member === true);

export const isAdmin = (member) =>
    member?.status === "creator" || member?.status === "administrator";

/** Why the bot cannot do its job in a protected chat, or null.
 * `chat`: `{ type, action, requests }`. */
export function protectedProblem(self, { type, action, requests }) {
    if (!isPresent(self)) return "removed";
    if (!isAdmin(self)) return "not_admin";
    if (type !== "channel") {
        if (action === "mute" && type !== "supergroup") return "basic_group";
        if (action === "mute" && !self.can_restrict_members) return "no_mute";
        if (action === "delete" && !self.can_delete_messages)
            return "no_delete";
    }
    return (requests || type === "channel") && !self.can_invite_users
        ? "no_invite"
        : null;
}

export const PROBLEMS = {
    removed: "I am not in this chat any more. Add me back as an admin.",
    not_admin: "I am not an admin in this chat. Make me one.",
    no_delete:
        "I am not allowed to delete messages in this chat. Turn on that right.",
    no_mute:
        "I am not allowed to restrict people in this chat. Turn on that right.",
    no_invite:
        "I am not allowed to add people in this chat. Turn on that right.",
    basic_group:
        "Telegram only allows muting in larger groups. Choose Delete instead.",
    no_link: "I need the right to add people, to make an invite link.",
};
