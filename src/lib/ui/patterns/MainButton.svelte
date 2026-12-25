<script lang="ts">
import Button from "../primitives/Button.svelte";
import {
    bottomButton,
    hideKeyboard,
    type Position,
    secondaryButton,
} from "../telegram";
import { getCovered } from "./covered";

type Action = {
    label: string;
    disabled?: boolean;
    busy?: boolean;
    /** Telegram's button only: a shimmer across it. */
    shine?: boolean;
    /** Telegram's button only: a custom emoji's id, before the label. */
    emoji?: string;
    onclick: () => void;
};

let {
    label,
    disabled = false,
    busy = false,
    shine,
    emoji,
    onclick,
    secondary,
}: Action & {
    /** A second, quieter action. `position` is against the main one. */
    secondary?: Action & { position?: Position };
} = $props();

// Telegram's button is outside the page: a tap on it leaves the keyboard up.
const native = (tap: () => void) => () => {
    hideKeyboard();
    tap();
};

const owner = {};
const covered = getCovered();
let drawn = $state(false);
let drawnSecond = $state(false);

$effect(() => {
    const state = covered()
        ? null
        : { label, disabled, busy, shine, emoji, onclick: native(onclick) };
    drawn = !bottomButton(state, undefined, owner);
});
$effect(() => {
    const state =
        covered() || !secondary
            ? null
            : { ...secondary, onclick: native(secondary.onclick) };
    drawnSecond = !secondaryButton(state, undefined, owner) && !!secondary;
});
$effect(() => () => {
    bottomButton(null, undefined, owner);
    secondaryButton(null, undefined, owner);
});
</script>

{#if drawn || drawnSecond}
    <div class={["ui-main-button", secondary?.position ?? "left"]}>
        {#if drawnSecond && secondary}
            <Button
                tone="quiet"
                label={secondary.label}
                disabled={secondary.disabled}
                busy={secondary.busy}
                onclick={secondary.onclick}
            />
        {/if}
        {#if drawn}<Button {label} {disabled} {busy} {onclick} />{/if}
    </div>
{/if}

<style>
.ui-main-button {
    --ui-button: var(--ui-main-button);
    --ui-r-button: var(--ui-r-main-button);
    --ui-weight-button: 500;
    --ui-body: var(--ui-main-button-text);
    position: sticky;
    bottom: 0;
    z-index: var(--ui-z-bar);
    display: grid;
    margin: auto calc(-1 * (var(--ui-safe-right) + var(--ui-gutter))) 0
        calc(-1 * (var(--ui-safe-left) + var(--ui-gutter)));
    padding: var(--ui-main-button-gap)
        calc(var(--ui-safe-right) + var(--ui-main-button-gap))
        calc(var(--ui-safe-bottom) + var(--ui-main-button-gap))
        calc(var(--ui-safe-left) + var(--ui-main-button-gap));
    background: var(--ui-card);
    gap: var(--ui-main-button-gap);
}
.left,
.right {
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
}
/* The secondary one is first in the markup. */
.right > :global(:first-child:not(:only-child)),
.bottom > :global(:first-child:not(:only-child)) {
    order: 1;
}
</style>
