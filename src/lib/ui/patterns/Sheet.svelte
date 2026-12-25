<script lang="ts">
import type { Snippet } from "svelte";
import { openLayer } from "./layer";
import Screen from "./Screen.svelte";

let {
    covered = false,
    label,
    children,
}: {
    covered?: boolean;
    /** Names a sheet that has no Hero with a title. */
    label?: string;
    children: Snippet;
} = $props();

const id = $props.id();
const layer = openLayer(id);
</script>

<!-- biome-ignore lint/a11y/useAriaPropsSupportedByRole: the spread gives it role="dialog" -->
<div
    class="ui-sheet"
    inert={covered}
    aria-label={label}
    {...layer}
>
    <Screen {covered}>{@render children()}</Screen>
</div>

<style>
/* Its own scroller: a drag past its end must not move the page beneath. */
.ui-sheet {
    --ui-screen-min: 100%;
    position: fixed;
    inset: 0;
    z-index: var(--ui-z-sheet);
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--ui-page);
    animation: sheet-in var(--ui-swift) var(--ui-ease-page);
}
.ui-sheet:focus {
    outline: none;
}
@keyframes sheet-in {
    from {
        transform: scale(1.02);
        opacity: 0;
    }
}
</style>
