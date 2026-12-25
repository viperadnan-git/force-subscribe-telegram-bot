<script lang="ts">
import type { Snippet } from "svelte";
import Icon from "../primitives/Icon.svelte";

let {
    tone = "danger",
    children,
}: { tone?: "danger" | "info"; children: Snippet } = $props();
</script>

<div class="ui-alert {tone}" role={tone === "danger" ? "alert" : "status"}>
    <span class="icon"><Icon name="info" size={18} /></span>
    <p>{@render children()}</p>
</div>

<style>
.ui-alert {
    display: flex;
    align-items: flex-start;
    gap: var(--ui-inline-gap);
    padding: 12px var(--ui-row-pad);
    border-radius: var(--ui-r-card);
    background: color-mix(in srgb, currentcolor 15%, transparent);
    font-size: var(--ui-note);
    line-height: 18px;
    animation: alert-in var(--ui-swift) var(--ui-ease-out);
}
/* A Row's icon slot, one line tall. */
.icon {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: var(--ui-icon-slot);
    height: 18px;
    padding: 0 7px 0 1px;
}
p {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
}
.danger {
    color: var(--ui-danger);
}
.info {
    color: var(--ui-accent);
}
@keyframes alert-in {
    from {
        transform: translateY(-4px);
        opacity: 0;
    }
}
</style>
