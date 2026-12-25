<script lang="ts">
import { tick } from "svelte";
import { selection } from "../telegram/haptics";
import Icon, { type IconName } from "./Icon.svelte";

let {
    options,
    value,
    label,
    onpick,
    disabled = false,
}: {
    options: readonly { value: string; label: string; icon: IconName }[];
    /** The one chosen, where one always is: a picture over each name. */
    value?: string;
    label?: string;
    onpick: (value: string) => void;
    disabled?: boolean;
} = $props();

const id = $props.id();
const picker = $derived(value !== undefined);
// No room for an icon beside each name.
const stacked = $derived(!picker && options.length > 3);

let group: HTMLFieldSetElement;

async function choose(next: string) {
    selection();
    onpick(next);
    // `value` decides, not the tap: the caller may ask first, or refuse.
    await tick();
    for (const radio of group.querySelectorAll("input"))
        radio.checked = radio.value === value;
}
</script>

<fieldset
    bind:this={group}
    class={["ui-choices", { picker, stacked }]}
    role={picker ? "radiogroup" : undefined}
    aria-label={label}
>
    {#each options as option (option.value)}
        {#if picker}
            <label class={{ on: option.value === value, disabled }}>
                <input
                    type="radio"
                    name={id}
                    value={option.value}
                    checked={option.value === value}
                    {disabled}
                    onchange={() => choose(option.value)}
                />
                <Icon name={option.icon} size={44} />
                <span>{option.label}</span>
            </label>
        {:else}
            <button type="button" {disabled} onclick={() => onpick(option.value)}>
                <Icon name={option.icon} size={20} />
                <span>{option.label}</span>
            </button>
        {/if}
    {/each}
</fieldset>

<style>
.ui-choices {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
}
.ui-choices:not(:last-child) {
    margin-bottom: 1px;
    box-shadow: 0 1px 0 var(--ui-separator);
}
button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--ui-inline-gap);
    min-height: var(--ui-row);
    padding: var(--ui-row-block) calc(var(--ui-inline-gap) / 2);
    color: var(--ui-accent);
    font-size: var(--ui-body);
    line-height: 20px;
}
button:not(:first-child) {
    border-left: 1px solid var(--ui-separator);
}
button:disabled,
.disabled {
    opacity: var(--ui-disabled);
    cursor: default;
}
.stacked button {
    flex-direction: column;
    justify-content: flex-start;
    gap: 3px;
    font-size: var(--ui-caption);
    line-height: calc(10 / 7);
}
label {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 18px 4px 12px;
    color: var(--ui-muted);
    font-size: var(--ui-caption);
    line-height: calc(10 / 7);
    text-align: center;
}
label:not(.disabled) {
    cursor: pointer;
}
input {
    position: absolute;
    width: 0;
    height: 0;
    margin: 0;
    opacity: 0;
}
label:has(:focus-visible) {
    outline: 2px solid var(--ui-accent);
    outline-offset: -2px;
}
label > span {
    padding: 3px 8px 2px;
    border-radius: var(--ui-r-pill);
}
label > :global(*) {
    transition: all var(--ui-quick) ease-in;
}
/* Disabled, the whole option has faded already. */
label:not(.on, .disabled) > :global(.ui-icon) {
    opacity: 0.4;
}
.on > span {
    background: var(--ui-button-bg);
    color: var(--ui-on-accent);
}
@media (hover: hover) and (pointer: fine) {
    :is(button:enabled, label:not(.disabled)):hover {
        background: var(--ui-hover);
    }
}
:is(button:enabled, label:not(.disabled)):active {
    background: var(--ui-hover);
    transition: background-color 0s var(--ui-press-delay);
}
</style>
