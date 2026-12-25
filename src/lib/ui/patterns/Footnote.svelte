<script lang="ts">
import type { Snippet } from "svelte";
import Icon from "../primitives/Icon.svelte";

let {
    tone = "",
    busy = false,
    id,
    children,
}: {
    tone?: "" | "danger" | "success";
    busy?: boolean;
    /** For the field it explains: its `describedby`. */
    id?: string;
    children: Snippet;
} = $props();
</script>

<p {id} class={["ui-footnote", tone, { busy }]}>
    {#if busy}<Icon name="spinner" size={18} />{/if}
    {@render children()}
</p>

<style>
.ui-footnote {
    margin: var(--ui-note-gap) 0;
    padding: 0 var(--ui-row-pad);
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 18px;
    overflow-wrap: anywhere;
}
.ui-footnote + :global(.ui-footnote) {
    margin-top: 0;
}
.busy {
    display: flex;
    gap: 4px;
}
.success {
    color: var(--ui-success);
}
.danger {
    color: var(--ui-danger);
}
</style>
