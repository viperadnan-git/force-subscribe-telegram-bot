import type { IconName } from "../primitives/Icon.svelte";

/** The Bot API's InlineKeyboardButton, so a message's own `inline_keyboard`
 * can be passed as it is. */
export type InlineButton = {
    text: string;
    style?: "primary" | "success" | "danger";
    /** Not drawn: only the bot can fetch a custom emoji. */
    icon_custom_emoji_id?: string;
    callback_data?: string;
    url?: string;
    login_url?: { url: string };
    web_app?: { url: string };
    copy_text?: { text: string };
    switch_inline_query?: string;
    switch_inline_query_current_chat?: string;
    switch_inline_query_chosen_chat?: object;
    callback_game?: object;
    pay?: boolean;
    disabled?: object;
};

const TELEGRAM =
    /^(?:tg:|(?:https?:\/\/)?(?:t|telegram)\.(?:me|dog)(?:[/?]|$))/i;

/** What Telegram draws in the corner: where a tap leads, when it leaves the
 * chat. A plain button, a game and a link inside Telegram have none. */
export function cornerIcon(button: InlineButton): IconName | undefined {
    const { url } = button;
    if (button.web_app) return "apps";
    if (button.login_url) return "arrow-up-right";
    if (url !== undefined) {
        if (!TELEGRAM.test(url)) return "arrow-up-right";
        return /[?&]startapp\b/.test(url) ? "apps" : undefined;
    }
    if (button.copy_text) return "copy";
    if (button.pay) return "card";
    // Each may be an empty string.
    if (
        button.switch_inline_query !== undefined ||
        button.switch_inline_query_current_chat !== undefined ||
        button.switch_inline_query_chosen_chat
    )
        return "forward";
}

/** The label in pieces. On a Pay button Telegram draws a star for ⭐ and XTR,
 * which are the odd pieces. */
export const labelParts = ({ text, pay }: InlineButton) =>
    pay ? text.split(/(⭐\uFE0F?|XTR)/u) : [text];
