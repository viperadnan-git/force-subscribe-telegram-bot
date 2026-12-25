<script lang="ts">
import type { Snippet } from "svelte";

let { children }: { children: Snippet } = $props();
</script>

<footer class="ui-page-footer">{@render children()}</footer>

<style>
.ui-page-footer {
    margin: var(--ui-note-gap) 0;
    padding: 0 var(--ui-row-pad);
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 18px;
    text-align: center;
    overflow-wrap: anywhere;
}
</style>
