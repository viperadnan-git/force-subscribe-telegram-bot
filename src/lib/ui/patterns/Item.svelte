<script lang="ts">
import type { Snippet } from "svelte";

let { children }: { children: Snippet } = $props();
</script>

<div class="ui-item">{@render children()}</div>

<style>
.ui-item:not(:last-child) {
    margin-bottom: 1px;
}
.ui-item:not(:last-child, :has(+ :global(.ui-expand:last-child:not(.open)))) {
    box-shadow: 0 1px 0 var(--ui-separator);
}
</style>
