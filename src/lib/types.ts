export type Problem =
    | "removed"
    | "not_admin"
    | "no_delete"
    | "no_mute"
    | "no_invite"
    | "basic_group"
    | "no_link";

type Named = {
    chatId: number;
    type: "channel" | "group" | "supergroup";
    title: string;
    username: string | null;
    problem: Problem | null;
};

export type Required = Named & { link: string | null };

type Settings = {
    enabled: boolean;
    action: "delete" | "mute";
    requests: boolean;
    onJoin: boolean;
};
export type Patch = Partial<Settings>;

/** A chat on the list. `required`: how many chats it asks for. */
export type Summary = Named & Settings & { required: number };

export type Chat = Named &
    Settings & {
        required: Required[];
        joinLink: string | null;
        isGuard: boolean;
        version: number;
        paused: boolean;
        muted: number;
    };

export type Person = {
    userId: number;
    name: string | null;
    username: string | null;
    muted: boolean;
    allowed: boolean;
};

export type Boot = {
    chats: Summary[];
    isOwner: boolean;
    private: boolean;
    username: string;
};

export type JoinState = {
    chatId: number;
    title: string;
    photo: string | null;
    kind: "channel" | "group";
    done: boolean;
    url: string | null;
    required: {
        chatId: number;
        title: string;
        kind: "channel" | "group";
        url: string;
    }[];
};

export const isChannel = (chat: Named) => chat.type === "channel";
export const kindOf = (chat: Named) => (isChannel(chat) ? "channel" : "group");

export const summaryOf = ({ required, ...chat }: Chat): Summary => ({
    ...chat,
    required: required.length,
});
