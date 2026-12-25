<script lang="ts">
import { impact } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    name,
    label,
    tone = "accent",
    variant = "ghost",
    disabled = false,
    onclick,
}: {
    name: IconName;
    label: string;
    tone?: "accent" | "danger";
    /** ghost: the glyph alone. normal: a tinted disc, for the row's main
     * action. */
    variant?: "ghost" | "normal";
    disabled?: boolean;
    onclick: () => void;
} = $props();
</script>

<button
    type="button"
    class="ui-icon-button {tone} {variant}"
    aria-label={label}
    {disabled}
    onclick={() => {
        impact();
        onclick();
    }}
>
    <Icon {name} size={20} />
</button>

<style>
.ui-icon-button {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: var(--ui-icon-button);
    height: var(--ui-icon-button);
    border-radius: 50%;
    transition: background-color var(--ui-swift) var(--ui-ease);
}
.accent {
    color: var(--ui-accent);
}
.danger {
    color: var(--ui-danger);
}
/* The tap area. */
.ui-icon-button::before {
    content: "";
    position: absolute;
    inset: calc((var(--ui-icon-button) - var(--ui-tap)) / 2);
}
.normal {
    background: color-mix(in srgb, currentcolor 15%, transparent);
}
.ghost:is(:active, :global(.ui-pressed *)):not(:disabled) {
    background: var(--ui-press);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
.normal:is(:active, :global(.ui-pressed *)):not(:disabled) {
    background: color-mix(in srgb, currentcolor 26%, transparent);
    transition-duration: 0s;
    transition-delay: var(--ui-press-delay);
}
@media (hover: hover) and (pointer: fine) {
    .ghost:hover:not(:disabled) {
        background: var(--ui-hover);
    }
    .normal:hover:not(:disabled) {
        background: color-mix(in srgb, currentcolor 21%, transparent);
    }
}
.ui-icon-button:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
</style>
