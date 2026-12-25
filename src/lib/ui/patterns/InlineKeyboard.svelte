<script lang="ts">
import Icon from "../primitives/Icon.svelte";
import { cornerIcon, type InlineButton, labelParts } from "./keyboard";

let {
    rows,
    onpress,
}: {
    /** The Bot API's `inline_keyboard`. */
    rows: readonly (readonly InlineButton[])[];
    /** Without it they are only a picture of buttons. While a promise it
     * returned is pending, that button shows a spinner. */
    onpress?: (button: InlineButton) => unknown;
} = $props();

const waiting = $state<Record<string, boolean>>({});

async function press(button: InlineButton, key: string) {
    if (waiting[key]) return;
    waiting[key] = true;
    try {
        await onpress?.(button);
    } finally {
        waiting[key] = false;
    }
}
</script>

{#snippet face(button: InlineButton, busy = false)}
    {const icon = $derived(busy ? "spinner" : cornerIcon(button))}
    <span class="label">
        {#each labelParts(button) as part, n}{#if n % 2}<span class="star"><Icon name="star" size={14} /></span>{:else}{part}{/if}{/each}
    </span>
    {#if icon}<span class="corner"><Icon name={icon} size={11} /></span>{/if}
{/snippet}

<div class="ui-keyboard">
    {#each rows as row, i}
        <div class="row">
            {#each row as button, j}
                {const key = $derived(`${i}:${j}`)}
                {const look = $derived(["key", button.style, { off: button.disabled }])}
                {#if onpress}
                    <button
                        type="button"
                        class={look}
                        disabled={!!button.disabled}
                        aria-busy={!!waiting[key]}
                        onclick={() => press(button, key)}
                    >
                        {@render face(button, waiting[key])}
                    </button>
                {:else}
                    <span class={look}>{@render face(button)}</span>
                {/if}
            {/each}
        </div>
    {/each}
</div>

<style>
.ui-keyboard,
.row {
    display: grid;
    gap: var(--ui-keyboard-gap);
}
.row {
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
}
.key {
    --fill: var(--ui-quiet);
    --dark: color-mix(
        in srgb,
        var(--fill) var(--ui-fill-hover),
        var(--ui-fill-shade)
    );
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    height: var(--ui-keyboard-key);
    padding: 0 var(--ui-field-inset);
    border-radius: var(--ui-r-button);
    background-color: var(--fill);
    color: var(--ui-text);
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-button);
    line-height: 20px;
}
/* The message's own bottom corners. */
.row:last-child > .key:first-child {
    border-bottom-left-radius: var(--ui-r-message);
}
.row:last-child > .key:last-child {
    border-bottom-right-radius: var(--ui-r-message);
}
.primary {
    --fill: var(--ui-button-bg);
    color: var(--ui-on-accent);
}
.success {
    --fill: var(--ui-success-bg);
    color: var(--ui-on-success);
}
.danger {
    --fill: var(--ui-danger-bg);
    color: var(--ui-on-danger);
}
.label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.star {
    display: inline-block;
    margin: 0 2px;
    vertical-align: -2px;
}
.star > :global(svg) {
    fill: currentColor;
}
.corner {
    position: absolute;
    top: 5px;
    right: 5px;
    display: flex;
    opacity: 0.7;
}
.off {
    opacity: var(--ui-disabled);
    cursor: default;
}
@media (hover: hover) and (pointer: fine) {
    button.key:hover:enabled {
        background-color: var(--dark);
    }
}
button.key:is(:active, :global(.ui-pressed *)):enabled {
    background-color: var(--dark);
    transition: background-color 0s var(--ui-press-delay);
}
</style>
