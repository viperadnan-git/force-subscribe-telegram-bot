import { webApp } from "$ui/telegram";
import type { Boot, Chat, JoinState, Patch, Person } from "./types";

export class ApiError extends Error {
    constructor(
        message: string,
        readonly code?: string,
    ) {
        super(message);
    }
}

type Refused = { message?: string; parameters?: { code?: string } };
type Serverless = {
    call(
        name: string,
        input: unknown,
        cb: (error: Refused | null, result: unknown) => void,
    ): void;
};

const FAILED = "Something went wrong. Try again.";
const refused = (error: Refused) =>
    new ApiError(error.message || FAILED, error.parameters?.code);

// The webhook server marks the page. It goes with server/.
const ownServer = !!document.querySelector('meta[name="api"]');

async function post<T>(name: string, input: unknown): Promise<T> {
    const response = await fetch(`/api/${name}`, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            "x-init-data": webApp?.initData ?? "",
        },
        body: JSON.stringify(input),
    }).catch(() => {
        throw new ApiError("I can't reach the bot. Check your connection.");
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw refused(body);
    return body as T;
}

function call<T>(name: string, input: unknown = {}): Promise<T> {
    if (ownServer) return post(name, input);
    const serverless = webApp?.Serverless as Serverless | undefined;
    if (!serverless)
        return Promise.reject(
            new ApiError(
                "Open this app from the bot in Telegram.",
                "NO_BRIDGE",
            ),
        );
    return new Promise((resolve, reject) => {
        serverless.call(name, input, (error, result) =>
            error ? reject(refused(error)) : resolve(result as T),
        );
    });
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

// About 20 seconds.
const ASKS = 45;

/** Whatever has to ask Telegram: the bot queues it, and this waits. */
async function op<T>(name: string, input: unknown): Promise<T> {
    const { op: id } = await call<{ op: string }>("run", { op: name, input });
    for (let i = 0; i < ASKS; i++) {
        await pause(i < 4 ? 200 : 450);
        try {
            const state = await call<{ done: boolean; result: T }>("getOp", {
                id,
            });
            if (state.done) return state.result;
        } catch (error) {
            // No code: this one question got lost, which says nothing about
            // the op.
            if ((error as ApiError).code) throw error;
        }
    }
    throw new ApiError(
        "That is taking longer than usual. Give it a moment, then try again.",
        "SLOW",
    );
}

const chatFrom = (answer: { chat: Chat }) => answer.chat;

export const bootstrap = () => call<Boot>("bootstrap");
export const setPrivate = (on: boolean) => call("setPrivate", { on });

export const look = (chatId: number) =>
    op<{ chat: Chat }>("look", { chatId }).then(chatFrom);
export const add = (ref: string) =>
    op<{ chat: Chat }>("add", { ref }).then(chatFrom);
export const save = (chatId: number, version: number, patch: Patch) =>
    op<{ chat: Chat }>("save", { chatId, version, patch }).then(chatFrom);
export const remove = (chatId: number) => op("remove", { chatId });
export const addRequired = (chatId: number, ref: string) =>
    op<{ chat: Chat }>("addRequired", { chatId, ref }).then(chatFrom);
export const dropRequired = (chatId: number, requiredId: number) =>
    op<{ chat: Chat }>("dropRequired", { chatId, requiredId }).then(chatFrom);

export const people = (chatId: number, search: string) =>
    op<{ people: Person[]; more: boolean }>("people", { chatId, search });
export const setAllowed = (chatId: number, personId: number, on: boolean) =>
    op<{ muted: number }>("setAllowed", { chatId, personId, on });
/** Everyone the bot muted there, without `personId`. */
export const unmute = (chatId: number, personId?: number) =>
    op<{ muted: number }>("unmute", { chatId, personId });

export type Role = "protect" | "require";
export const pickButtons = (role: Role) =>
    op<{ channel: string; group: string }>("pick", { role });

type Pick = { chatId: number; title: string; error?: string };
/** The chat tapped in Telegram's list. It reaches the bot, not the app, so it
 * is asked for until it is there. */
export async function picked(): Promise<Pick | null> {
    for (let i = 0; i < 15; i++) {
        await pause(400);
        const { pick } = await call<{ pick: Pick | null }>("getPick");
        if (pick) return pick;
    }
    return null;
}

export const photos = (chatIds: number[], known: Record<number, string>) =>
    call<{
        photos: { chatId: number; id: string; uri: string }[];
        none: number[];
    }>("getPhotos", { chatIds, known });

export const joinState = (chatId: number) =>
    call<JoinState>("joinState", { chatId });
export const enter = (chatId: number) =>
    op<{ state: "in" | "missing" | "closed"; missing: number[] }>("enter", {
        chatId,
    });

export const message = (error: unknown) =>
    error instanceof Error ? error.message : FAILED;
