<script lang="ts">
import { quadOut } from "svelte/easing";
import { prefersReducedMotion } from "svelte/motion";
import { fly } from "svelte/transition";
import Icon from "../primitives/Icon.svelte";
import { toasts } from "./notice.svelte";

const motion = $derived({
    y: "120%",
    duration: prefersReducedMotion.current ? 0 : 300,
    easing: quadOut,
});
</script>

<!-- Always mounted: a live region added with its text may not be read out. -->
<div class="ui-toast">
    {#each [false, true] as danger}
        <div role={danger ? "alert" : "status"}>
            {#if toasts.current && (toasts.current.tone === "danger") === danger}
                {const { text, tone } = $derived(toasts.current)}
                <div class={["pill", tone]} transition:fly={motion}>
                    {#if tone === "success"}<Icon name="check" />{/if}
                    {text}
                </div>
            {/if}
        </div>
    {/each}
</div>

<style>
.ui-toast {
    position: fixed;
    display: grid;
    align-items: end;
    bottom: calc(var(--ui-safe-bottom) + 30px);
    left: 0;
    right: 0;
    z-index: var(--ui-z-dialog);
    padding: 0 20px;
    pointer-events: none;
}
.ui-toast > div {
    grid-area: 1 / 1;
}
:global(body:has(.ui-main-button)) .ui-toast {
    margin-bottom: calc(var(--ui-main-button) + 2 * var(--ui-main-button-gap));
}
.pill {
    display: flex;
    align-items: center;
    gap: 6px;
    width: fit-content;
    max-width: 460px;
    margin: auto;
    padding: 11px 16px;
    border-radius: 50px;
    background: color-mix(in srgb, var(--ui-text) 6%, var(--ui-quiet));
    box-shadow: var(--ui-toast-shadow);
    font-size: var(--ui-note);
    line-height: 20px;
    overflow-wrap: anywhere;
}
.danger {
    background: var(--ui-danger-bg);
    color: var(--ui-on-danger);
}
</style>
