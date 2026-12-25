<script lang="ts">
import type { Snippet } from "svelte";
import { openLink } from "../telegram";
import Icon from "./Icon.svelte";

let {
    href,
    onclick,
    arrow = false,
    children,
}: {
    href?: string;
    onclick?: () => void;
    arrow?: boolean;
    children: Snippet;
} = $props();
</script>

{#snippet content()}
    {@render children()}{#if arrow}<span class="arrow"
            ><Icon name="next" size={14} /></span
        >{/if}
{/snippet}

{#if href}
    <a
        class={["ui-link", { arrowed: arrow }]}
        {href}
        target="_blank"
        rel="noreferrer"
        onclick={(event) => {
            event.preventDefault();
            onclick?.();
            openLink(href);
        }}>{@render content()}</a
    >
{:else}
    <button type="button" class={["ui-link", { arrowed: arrow }]} {onclick}
        >{@render content()}</button
    >
{/if}

<style>
.ui-link {
    color: var(--ui-accent);
    text-align: inherit;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
.ui-link:is(:active, :global(.ui-pressed *)) {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
/* One piece: the arrow never wraps alone. */
.arrowed {
    white-space: nowrap;
}
/* The box is the arrow's ink; the wider glyph overflows it evenly. */
.arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 8.5px;
    height: 1lh;
    vertical-align: top;
}
</style>
