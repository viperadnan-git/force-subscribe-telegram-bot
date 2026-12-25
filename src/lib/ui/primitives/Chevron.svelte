<script lang="ts">
import Icon from "./Icon.svelte";

let { accent = false }: { accent?: boolean } = $props();
</script>

<span class={["ui-chevron", { accent }]}><Icon name="next" size={18} /></span>

<style>
/* The box is the arrow's ink; the wider glyph overflows it evenly. */
.ui-chevron {
    position: absolute;
    top: 0;
    bottom: 0;
    right: var(--ui-row-end);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 9px;
    color: var(--ui-caret);
    pointer-events: none;
}
.accent {
    color: var(--ui-accent);
}
</style>
