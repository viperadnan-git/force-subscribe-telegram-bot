import { kv } from "sdk";

// Who owns the bot, and whether only they may use it: `{ owner, private }`.
const KEY = "access";
const NOBODY = { owner: null, private: false };

export const access = async () => (await kv.get(KEY)) ?? NOBODY;

/** `change` gets the current value and returns the next, or null to leave it.
 * True if it was changed. */
async function update(change) {
    let current = await kv.get(KEY);
    for (;;) {
        const next = change(current ?? NOBODY);
        if (!next) return false;
        const { ok, value } = await kv.compareAndSwap(KEY, current, next);
        if (ok) return true;
        current = value;
    }
}

/** False when someone else already owns it. */
export const claimFree = (userId) =>
    update((now) => (now.owner === null ? { ...now, owner: userId } : null));

export const setOwner = (userId) =>
    update((now) => ({ ...now, owner: userId }));

/** False when `from` does not own it any more. */
export const passOn = (from, to) =>
    update((now) => (now.owner === from ? { ...now, owner: to } : null));

export const setPrivate = (owner, on) =>
    update((now) => (now.owner === owner ? { ...now, private: on } : null));

/** True for whoever a private bot does not serve. */
export async function isShutOut(userId) {
    const { owner, private: locked } = await access();
    return locked && owner !== userId;
}
