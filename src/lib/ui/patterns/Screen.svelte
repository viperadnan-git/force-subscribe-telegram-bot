<script lang="ts">
import type { Snippet } from "svelte";
import { setCovered } from "./covered";

let {
    covered = false,
    children,
}: {
    /** Another page is on top: takes no input, gives up the bottom button. */
    covered?: boolean;
    children: Snippet;
} = $props();

setCovered(() => covered);
</script>

<div class="ui-screen" inert={covered}>{@render children()}</div>

<style>
.ui-screen {
    display: flex;
    flex-direction: column;
    gap: var(--ui-section-gap);
    width: 100%;
    max-width: 560px;
    /* A Sheet sets this to its own height. */
    min-height: var(--ui-screen-min, var(--tg-viewport-stable-height, 100dvh));
    margin: 0 auto;
    padding: max(var(--ui-screen-start), var(--ui-safe-top))
        calc(var(--ui-safe-right) + var(--ui-gutter))
        calc(var(--ui-safe-bottom) + var(--ui-screen-end))
        calc(var(--ui-safe-left) + var(--ui-gutter));
    background: var(--ui-page);
    color: var(--ui-text);
}
.ui-screen:has(> :global(.ui-main-button)) {
    padding-bottom: 0;
}
.ui-screen:has(> :global(.ui-main-button))
    :global(:is(input, textarea, select, button)) {
    scroll-margin-bottom: calc(
        var(--ui-main-button) + 3 * var(--ui-main-button-gap) +
            var(--ui-safe-bottom)
    );
}
</style>
