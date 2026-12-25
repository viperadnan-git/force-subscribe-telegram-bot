<script lang="ts">
import type { Snippet } from "svelte";
import InlineKeyboard from "./InlineKeyboard.svelte";
import type { InlineButton } from "./keyboard";

let {
    own = false,
    forwarded,
    media,
    keyboard,
    onpress,
    children,
}: {
    /** Sent by the user: on the right, in the button's colour. */
    own?: boolean;
    /** Who it was forwarded from. */
    forwarded?: string;
    /** A picture, from edge to edge. */
    media?: Snippet;
    /** The buttons under it: the Bot API's `inline_keyboard`. */
    keyboard?: readonly (readonly InlineButton[])[];
    /** See InlineKeyboard. */
    onpress?: (button: InlineButton) => unknown;
    /** The text, or a caption. */
    children?: Snippet;
} = $props();

const keyed = $derived(!!keyboard?.length);
</script>

<div class={["ui-message", { own }]}>
    <div class={["bubble", { left: !own || keyed, right: own || keyed }]}>
        {#if forwarded}
            <span class="forwarded">Forwarded from <b>{forwarded}</b></span>
        {/if}
        {#if media}<div class="media">{@render media()}</div>{/if}
        {#if children}<div class="body">{@render children()}</div>{/if}
    </div>
    {#if keyboard && keyed}<InlineKeyboard rows={keyboard} {onpress} />{/if}
</div>

<style>
.ui-message {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ui-keyboard-gap);
    align-self: flex-start;
    width: fit-content;
    max-width: min(100%, var(--ui-message));
}
.own {
    margin-left: auto;
}
.bubble {
    overflow: hidden;
    border-radius: var(--ui-r-message);
    background: var(--ui-inset);
    font-size: var(--ui-body);
    line-height: 20px;
}
.own > .bubble {
    background: var(--ui-button-bg);
    color: var(--ui-on-accent);
}
/* The tight corners: the sender's side, or both over a keyboard. */
.left {
    border-bottom-left-radius: var(--ui-r-message-tail);
}
.right {
    border-bottom-right-radius: var(--ui-r-message-tail);
}
.forwarded {
    display: block;
    padding: var(--ui-row-block) var(--ui-field-inset) 0;
    color: var(--ui-accent);
    font-size: var(--ui-note);
    line-height: 18px;
    overflow-wrap: anywhere;
}
.own .forwarded {
    color: inherit;
}
b {
    font-weight: var(--ui-weight-button);
}
.forwarded + .media {
    margin-top: var(--ui-row-block);
}
.body {
    padding: var(--ui-row-block) var(--ui-field-inset);
    overflow-wrap: anywhere;
}
.forwarded + .body {
    padding-top: 4px;
}
</style>
