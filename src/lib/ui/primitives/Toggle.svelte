<script lang="ts">
import Row from "../patterns/Row.svelte";
import { impact } from "../telegram/haptics";

let {
    checked = $bindable(),
    label,
    disabled = false,
    row = false,
    description,
    onchange,
}: {
    checked?: boolean;
    label: string;
    disabled?: boolean;
    /** A line in a card, with its label. */
    row?: boolean;
    description?: string;
    onchange?: (checked: boolean) => void;
} = $props();

const id = $props.id();
</script>

{#snippet control()}
    <button
        type="button"
        class={["ui-toggle", { on: checked }]}
        role="switch"
        aria-checked={!!checked}
        aria-label={label}
        aria-describedby={row && description ? id : undefined}
        {disabled}
        onclick={() => {
            checked = !checked;
            impact();
            onchange?.(checked);
        }}
    >
        <span class="knob"></span>
    </button>
{/snippet}

{#snippet detail()}<span {id}>{description}</span>{/snippet}

{#if row}
    <Row
        {label}
        {disabled}
        detail={description ? detail : undefined}
        trailing={control}
    />
{:else}
    {@render control()}
{/if}

<style>
.ui-toggle {
    --inset: calc((var(--ui-toggle-h) - var(--ui-toggle-knob)) / 2);
    position: var(--ui-toggle-position, relative);
    display: inline-flex;
    flex-shrink: 0;
    width: var(--ui-toggle-w);
    height: var(--ui-toggle-h);
    padding: var(--inset);
    border-radius: var(--ui-r-pill);
    background: var(--ui-toggle-off);
    transition: background-color 0.1s ease-in;
}
.ui-toggle::after {
    content: "";
    position: absolute;
    inset: var(
        --ui-toggle-hit,
        calc((var(--ui-toggle-h) - var(--ui-row)) / 2) -8px
    );
}
.on {
    background: var(--ui-button-bg);
}
.knob {
    width: var(--ui-toggle-knob);
    height: var(--ui-toggle-knob);
    border-radius: 50%;
    background: var(--ui-card);
    transition: transform 0.3s cubic-bezier(0.23, 1, 0.32, 1);
}
.on .knob {
    transform: translateX(
        calc(var(--ui-toggle-w) - var(--ui-toggle-knob) - 2 * var(--inset))
    );
}
.ui-toggle:disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
</style>
