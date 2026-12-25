<script lang="ts">
import type { Snippet } from "svelte";
import { setCovered } from "./covered";

let {
    covered,
    children,
}: {
    /** Another layer is on top: every MainButton in this one lets go of
     * Telegram's. */
    covered: boolean;
    children: Snippet;
} = $props();

setCovered(() => covered);
</script>

<div inert={covered}>
    {@render children()}
</div>

<style>
div {
    display: contents;
}
</style>
