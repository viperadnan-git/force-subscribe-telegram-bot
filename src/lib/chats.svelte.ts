import { toast } from "$ui/patterns/notice.svelte";
import { notify } from "$ui/telegram/haptics";
import * as api from "./api";
import { slot } from "./store.svelte";
import { type Boot, type Chat, type Patch, summaryOf } from "./types";

// What the app knows, shown at once from the last visit and then looked up
// again. An answer that was asked for before a change must not undo it on the
// screen, so every change makes the answers still under way stale.

const EMPTY: Boot = { chats: [], isOwner: false, private: false, username: "" };
const bootSlot = slot<Boot | null>("fsub:boot:1", null);
const chatSlot = (id: number) => slot<Chat | null>(`fsub:chat:1:${id}`, null);

const held = bootSlot.read();
export const app = $state({
    boot: held ?? EMPTY,
    loading: !held,
    error: "",
    locked: false,
});

let age = 0;
function setBoot(boot: Boot) {
    age++;
    app.boot = boot;
    app.loading = false;
    bootSlot.write(boot);
}

export async function load() {
    const asked = age;
    try {
        const boot = await api.bootstrap();
        app.error = "";
        app.locked = false;
        if (asked === age) setBoot(boot);
    } catch (error) {
        if ((error as api.ApiError).code === "PRIVATE") {
            for (const { chatId } of app.boot.chats) chatSlot(chatId).clear();
            bootSlot.clear();
            app.boot = EMPTY;
            app.locked = true;
        } else app.error = api.message(error);
    }
    app.loading = false;
}

function list(chat: Chat) {
    const others = app.boot.chats.filter((c) => c.chatId !== chat.chatId);
    const chats = [...others, summaryOf(chat)].sort((a, b) =>
        a.title.localeCompare(b.title),
    );
    setBoot({ ...app.boot, chats });
}

function unlist(id: number) {
    chatSlot(id).clear();
    open.delete(id);
    const chats = app.boot.chats.filter((c) => c.chatId !== id);
    setBoot({ ...app.boot, chats });
}

// The page says why at its top, which may be out of sight.
function ended(saved: boolean) {
    notify(saved ? "success" : "error");
    if (saved) toast("Saved");
    else toast("Not saved", "danger");
}

export async function setPrivate(on: boolean) {
    const was = app.boot.private;
    setBoot({ ...app.boot, private: on });
    toast("Saving", "busy");
    try {
        await api.setPrivate(on);
        ended(true);
        app.error = "";
    } catch (error) {
        setBoot({ ...app.boot, private: was });
        app.error = api.message(error);
        ended(false);
    }
}

class Held {
    chat = $state<Chat | null>(null);
    error = $state("");

    // As the bot last said it. `chat` is ahead of it while something is saved.
    #server: Chat | null = null;
    #saving = 0;
    #age = 0;
    #last: Promise<unknown> = Promise.resolve();

    constructor(readonly id: number) {
        this.chat = this.#server = chatSlot(id).read();
    }

    take(chat: Chat) {
        this.#server = chat;
        if (this.#saving) return;
        this.chat = chat;
        chatSlot(this.id).write(chat);
        list(chat);
    }

    async look() {
        const asked = this.#age;
        try {
            const chat = await api.look(this.id);
            if (asked !== this.#age) return;
            this.error = "";
            this.take(chat);
        } catch (error) {
            if (asked !== this.#age) return;
            this.error = api.message(error);
            const { code } = error as api.ApiError;
            if (code === "NOT_ADMIN" || code === "NOT_FOUND") {
                unlist(this.id);
                this.chat = this.#server = null;
            }
        }
    }

    /** Shows `guess` at once and sends it. One at a time, as each needs the
     * version the one before it made. */
    change(
        guess: (chat: Chat) => Chat,
        send: (version: number) => Promise<Chat>,
    ) {
        if (!this.chat) return;
        this.#age++;
        this.#saving++;
        this.chat = guess(this.chat);
        this.error = "";
        toast("Saving", "busy");
        this.#last = this.#last.then(async () => {
            let stale = false;
            try {
                this.#server = await send(this.#server?.version ?? 0);
            } catch (error) {
                this.error = api.message(error);
                stale = (error as api.ApiError).code === "CONFLICT";
            }
            if (--this.#saving) return;
            if (this.#server) this.take(this.#server);
            ended(!this.error);
            if (!stale) return;
            // The page follows, but still says why the change is gone.
            const why = this.error;
            await this.look();
            this.error ||= why;
        });
    }

    save = (patch: Patch) =>
        this.change(
            (chat) => ({ ...chat, ...patch }),
            (version) => api.save(this.id, version, patch),
        );

    drop = (requiredId: number) =>
        this.change(
            (chat) => ({
                ...chat,
                required: chat.required.filter((r) => r.chatId !== requiredId),
            }),
            () => api.dropRequired(this.id, requiredId),
        );

    setMuted(muted: number) {
        if (this.chat) this.take({ ...this.chat, muted });
    }
}

const open = new Map<number, Held>();

export function chatOf(id: number) {
    let chat = open.get(id);
    if (!chat) {
        chat = new Held(id);
        open.set(id, chat);
    }
    return chat;
}

export async function removeChat(id: number) {
    await api.remove(id);
    unlist(id);
}
