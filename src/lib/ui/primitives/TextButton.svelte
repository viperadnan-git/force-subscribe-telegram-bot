<script lang="ts">

let {
    label,
    tone = "accent",
    disabled = false,
    onclick,
}: {
    label: string;
    tone?: "accent" | "danger";
    disabled?: boolean;
    onclick: () => void;
} = $props();
</script>

<button
    type="button"
    class="ui-text-button {tone}"
    {disabled}
    {onclick}>{label}</button
>

<style>
.ui-text-button {
    position: relative;
    font-size: var(--ui-body);
    font-weight: var(--ui-weight-heading);
    line-height: 28px;
    overflow-wrap: anywhere;
    transition: opacity var(--ui-quick) var(--ui-ease);
}
/* The tap area. */
.ui-text-button::before {
    content: "";
    position: absolute;
    inset: calc((28px - var(--ui-tap)) / 2) -10px;
}
.accent {
    color: var(--ui-accent);
}
.danger {
    color: var(--ui-danger);
}
.ui-text-button:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
.ui-text-button:is(:active, :global(.ui-pressed *)):not(:disabled) {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
</style>
