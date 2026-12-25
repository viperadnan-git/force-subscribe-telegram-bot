type NativeButton = {
    setParams(params: {
        text?: string;
        is_active?: boolean;
        is_visible?: boolean;
        color?: string;
        text_color?: string;
        position?: Position;
        /** Bot API 7.10. */
        has_shine_effect?: boolean;
        /** Bot API 9.5. */
        icon_custom_emoji_id?: string;
    }): void;
    showProgress(leaveActive?: boolean): void;
    hideProgress(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
};

/** Where the secondary button stands, against the main one. */
export type Position = "left" | "right" | "top" | "bottom";

type WebApp = {
    initData: string;
    Serverless?: unknown;
    initDataUnsafe?: { user?: { id: number; allows_write_to_pm?: boolean } };
    ready(): void;
    expand(): void;
    close(): void;
    platform?: string;
    onEvent?(event: "themeChanged", cb: () => void): void;
    themeParams?: {
        hint_color?: string;
        button_color?: string;
        button_text_color?: string;
    };
    MainButton?: NativeButton;
    /** Bot API 7.10. */
    SecondaryButton?: NativeButton;
    isExpanded?: boolean;
    disableVerticalSwipes?(): void;
    // Colour keys, not hex, so they follow the user's theme.
    setHeaderColor?(color: string): void;
    setBackgroundColor?(color: string): void;
    setBottomBarColor?(color: string): void;
    openLink?(url: string): void;
    openTelegramLink?(url: string): void;
    isVersionAtLeast?(version: string): boolean;
    requestWriteAccess?(cb?: (allowed: boolean) => void): void;
    requestChat?(requestId: string, cb?: (ok: boolean) => void): void;
    HapticFeedback?: {
        notificationOccurred(t: "error" | "success" | "warning"): void;
        impactOccurred(
            style: "light" | "medium" | "heavy" | "rigid" | "soft",
        ): void;
        selectionChanged(): void;
    };
    BackButton?: {
        show(): void;
        hide(): void;
        onClick(cb: () => void): void;
    };
    /** Bot API 7.0. */
    SettingsButton?: {
        show(): void;
        hide(): void;
        onClick(cb: () => void): void;
    };
    /** Bot API 6.2. */
    showPopup?(
        params: { title?: string; message: string; buttons?: PopupButton[] },
        cb?: (id: string | null) => void,
    ): void;
    enableClosingConfirmation?(): void;
    disableClosingConfirmation?(): void;
    /** Bot API 9.1. */
    hideKeyboard?(): void;
};

export type PopupButton = {
    id?: string;
    /** ok, close and cancel carry Telegram's own, translated text. */
    type?: "default" | "ok" | "close" | "cancel" | "destructive";
    text?: string;
};

type WithTelegram = { Telegram?: { WebApp?: WebApp } };

export const webApp = (globalThis as WithTelegram).Telegram?.WebApp;

/** Version-gated methods exist on every client and throw when too old, so
 * optional chaining is no protection. */
export function safely(call: () => void) {
    try {
        call();
    } catch {}
}

/** `<html data-ui-palette="…">` switches the user's theme off: see the end of
 * tokens.css. */
const ownPalette = () =>
    globalThis.document?.documentElement.dataset.uiPalette !== undefined;

/** A token as the page shows it. Its own text may be a light-dark(), which
 * Telegram cannot read. */
function token(name: string) {
    const probe = document.createElement("i");
    probe.style.color = `var(${name})`;
    document.documentElement.append(probe);
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
}

let header: string | undefined;

function paint(app = webApp) {
    // Header and overscroll default to bg_color, which seams against the
    // grouped-list background.
    const page = ownPalette() ? token("--ui-page") : "secondary_bg_color";
    safely(() => app?.setHeaderColor?.(header ? token(header) : page));
    safely(() => app?.setBackgroundColor?.(page));
    safely(() => app?.setBottomBarColor?.(page));
}

/** Telegram's header in a token's colour, for a page whose top is not
 * `--ui-page`. Without one, the page's again. */
export function headerColor(name?: string, app = webApp) {
    header = name;
    paint(app);
}

export function init(app = webApp) {
    if (!app) return;

    app.ready();
    app.expand();

    safely(() => app.disableVerticalSwipes?.());

    paint(app);
    // A colour that was set stays when the theme changes.
    safely(() => app.onEvent?.("themeChanged", () => paint(app)));
}

export function backButton(visible: boolean) {
    safely(() =>
        visible ? webApp?.BackButton?.show() : webApp?.BackButton?.hide(),
    );
}

export const onBackButton = (cb: () => void) =>
    safely(() => webApp?.BackButton?.onClick(cb));

/** Call once; show it with `settingsButton`. */
export const onSettingsButton = (cb: () => void) =>
    safely(() => webApp?.SettingsButton?.onClick(cb));

export function settingsButton(visible: boolean) {
    safely(() =>
        visible
            ? webApp?.SettingsButton?.show()
            : webApp?.SettingsButton?.hide(),
    );
}

export function closingConfirmation(on: boolean, app = webApp) {
    safely(() =>
        on
            ? app?.enableClosingConfirmation?.()
            : app?.disableClosingConfirmation?.(),
    );
}

/** The native button is outside the page, so a tap leaves the keyboard up. */
export const hideKeyboard = (app = webApp) =>
    safely(() => app?.hideKeyboard?.());

/** Resolves with the pressed button's id, or null when dismissed. Returns
 * null when it cannot be shown (no Telegram, over its limits, another popup
 * open), or would be in the user's theme over a palette. */
export function popup(
    params: { title?: string; message: string; buttons: PopupButton[] },
    app = webApp,
): Promise<string | null> | null {
    if (!app?.showPopup || app.platform === "unknown") return null;
    if (ownPalette()) return null;
    if (app.isVersionAtLeast?.("6.2") === false) return null;
    const { title = "", message, buttons } = params;
    if (title.length > 64 || !message || message.length > 256) return null;
    if (!buttons.length || buttons.length > 3) return null;
    if (buttons.some((b) => (b.text ?? "").length > 64)) return null;
    let settle: (id: string | null) => void = () => {};
    const pressed = new Promise<string | null>((resolve) => {
        settle = resolve;
    });
    try {
        // Throws while another popup is open.
        app.showPopup(params, (id) => settle(id ?? null));
    } catch {
        return null;
    }
    return pressed;
}

export const openLink = (url: string) => {
    if (webApp?.openLink) safely(() => webApp.openLink?.(url));
    else globalThis.open(url, "_blank");
};

export const openTelegramLink = (url: string) => {
    if (webApp?.openTelegramLink) webApp.openTelegramLink(url);
    else globalThis.open(url, "_blank");
};

export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

function onFocus(then: () => void) {
    const run = () => {
        if (!document.hidden) then();
    };
    addEventListener("focus", run);
    document.addEventListener("visibilitychange", run);
    return () => {
        removeEventListener("focus", run);
        document.removeEventListener("visibilitychange", run);
    };
}

// Chat lists open now. One closing is not the user coming back.
let picking = 0;

/** When the user is back from somewhere else. May run twice for one return.
 * Returns the unsubscribe. */
export const onReturn = (run: () => void) =>
    onFocus(() => {
        if (!picking) run();
    });

/** `unknown`: closed, and Telegram never said how, so ask the bot. `stuck`:
 * Telegram never answered an earlier one, and opens no other until the app is
 * reopened. */
export type PickResult =
    "picked" | "cancelled" | "unsupported" | "unknown" | "stuck";

// Telegram does not always say that the list was closed. Focus coming back
// ends the wait, after a moment for a late answer.
const SETTLE_MS = 700;

/** Opens Telegram's chat list for a button the bot prepared. Telegram Web may
 * open nothing and never answer: keep the page usable while this waits. */
export const requestChat = (requestId: string, app = webApp) =>
    new Promise<PickResult>((resolve) => {
        if (!app?.requestChat) return resolve("unsupported");
        picking++;
        let settled = false;
        let timer: ReturnType<typeof setTimeout>;
        const settle = (result: PickResult) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            stop();
            // The focus events of the list closing may come after the answer.
            setTimeout(() => picking--, SETTLE_MS);
            resolve(result);
        };
        const stop = onFocus(() => {
            clearTimeout(timer);
            timer = setTimeout(() => settle("unknown"), SETTLE_MS);
        });
        try {
            app.requestChat(requestId, (ok) =>
                settle(ok ? "picked" : "cancelled"),
            );
        } catch (e) {
            const opened = (e as Error)?.message === "WebAppRequestChatOpened";
            settle(opened ? "stuck" : "unsupported");
        }
    });

const CHANNELS = 1_000_000_000_000;

/** The id Telegram's own apps know a chat by. The Bot API makes a group's
 * negative, and a channel's or supergroup's -100 and then the id. */
export const bareId = (chatId: number) =>
    chatId < -CHANNELS ? -chatId - CHANNELS : Math.abs(chatId);

type BottomState = {
    label: string;
    disabled?: boolean;
    busy?: boolean;
    /** The secondary button only. */
    position?: Position;
    shine?: boolean;
    /** A custom emoji's id, shown before the label. */
    emoji?: string;
    onclick: () => void;
};

function driver(which: "MainButton" | "SecondaryButton") {
    const main = which === "MainButton";
    let tap: (() => void) | undefined;
    let holder: object | undefined;
    let extras = false;
    let redraw: (() => void) | undefined;
    let heard: WebApp | undefined;

    return function drive(
        state: BottomState | null,
        app = webApp,
        owner?: object,
    ): boolean {
        const button = app?.[which];
        // The script defines both in a plain browser too, drawing nothing.
        if (!button || app.platform === "unknown") return false;
        // With no isVersionAtLeast it is not the real script: let it through.
        if (!main && app.isVersionAtLeast?.("7.10") === false) return false;

        if (!state && owner && holder && holder !== owner) return true;
        holder = state ? owner : undefined;
        // A colour that was set stays when the theme changes.
        redraw = state ? () => drive(state, app, owner) : undefined;
        if (heard !== app) {
            heard = app;
            safely(() => app.onEvent?.("themeChanged", () => redraw?.()));
        }

        if (tap) button.offClick(tap);
        tap = state?.onclick;
        if (!state) {
            button.hideProgress();
            button.setParams({ is_visible: false });
            return true;
        }
        button.onClick(state.onclick);

        // Before setParams: hideProgress re-enables an inactive button.
        if (state.busy) button.showProgress();
        else button.hideProgress();
        // Clients do not dim an inactive button themselves.
        const own = ownPalette();
        const theme = own
            ? {
                  hint_color: token("--ui-muted"),
                  button_color: token("--ui-button-bg"),
              }
            : (app.themeParams ?? {});
        const color = state.disabled ? theme.hint_color : theme.button_color;
        // setParams throws on an empty label, and on one over 64.
        const text = state.label.trim().slice(0, 64);
        button.setParams({
            ...(text && { text }),
            is_active: !state.disabled && !state.busy,
            is_visible: true,
            ...(color && (main ? { color } : { text_color: color })),
            ...(own &&
                (main
                    ? { text_color: token("--ui-on-accent") }
                    : { color: token("--ui-page") })),
            ...(!main && { position: state.position ?? "left" }),
        });
        // Apart, and only once asked for: an older client may refuse them.
        if (state.shine || state.emoji || extras) {
            extras = !!(state.shine || state.emoji);
            safely(() =>
                button.setParams({
                    has_shine_effect: !!state.shine,
                    icon_custom_emoji_id: state.emoji ?? "",
                }),
            );
        }
        return true;
    };
}

/** null hides it, unless another owner holds it. False when there is no
 * button to drive. */
export const bottomButton = driver("MainButton");
export const secondaryButton = driver("SecondaryButton");
