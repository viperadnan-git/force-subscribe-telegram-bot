<script lang="ts">
import type { Snippet } from "svelte";
import { focusOnMount } from "../patterns/focus";
import { impact } from "../telegram/haptics";
import Icon from "./Icon.svelte";

let {
    // No fallback: Svelte refuses to bind undefined to a prop that has one.
    value = $bindable(),
    placeholder = "Search",
    label,
    name,
    status = "",
    describedby,
    autofocus = false,
    found,
    oninput,
}: {
    value?: string;
    placeholder?: string;
    label?: string;
    name?: string;
    /** error: a mark for the magnifier. busy: a spinner for the clear
     * button. */
    status?: "" | "error" | "busy";
    /** The id of the text that explains an error. */
    describedby?: string;
    autofocus?: boolean;
    /** Who was found: an Avatar for the magnifier. Locks the text until
     * cleared. */
    found?: Snippet;
    oninput?: (value: string) => void;
} = $props();

let input: HTMLInputElement;

/** Call within the tap that shows the field, or iOS keeps the keyboard shut. */
export const focus = () => input.focus();

function set(next: string) {
    value = next;
    oninput?.(next);
}
</script>

<label class={["ui-search-field", { found }]}>
    <span class={["icon", status]}>
        {#if found}
            {@render found()}
        {:else if status === "error"}
            <Icon name="alert" size={20} />
        {:else}
            <Icon name="search" size={17} />
        {/if}
    </span>
    <input
        bind:this={input}
        type="search"
        {value}
        {placeholder}
        {name}
        readonly={!!found}
        aria-busy={status === "busy"}
        aria-label={label ?? placeholder}
        aria-invalid={status === "error"}
        aria-describedby={describedby}
        oninput={(event) => set(event.currentTarget.value)}
        enterkeyhint="search"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        data-ui-autofocus={autofocus ? "" : undefined}
        {@attach focusOnMount}
    />
    <span class="end">
        <button
            type="button"
            class={{ shown: value && status !== "busy" }}
            aria-label="Clear"
            onclick={() => {
                impact();
                set("");
                input.focus();
            }}
        >
            <Icon name="close" size={18} />
        </button>
        <span class={["spinner", { shown: status === "busy" }]}>
            <Icon name="spinner" size={18} spin={status === "busy"} />
        </span>
    </span>
</label>

<style>
.ui-search-field {
    display: flex;
    align-items: center;
    height: var(--ui-field);
    border-radius: var(--ui-r-field);
    background: var(--ui-card);
    color: var(--ui-muted);
    cursor: text;
}
.icon {
    flex: none;
    display: flex;
    justify-content: center;
    width: calc(var(--ui-icon-box) + 2 * var(--ui-field-inset));
    padding-left: 5px;
}
.error {
    color: var(--ui-danger);
}
input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 12px 0;
    border: 0;
    border-radius: 0;
    appearance: none;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-body);
    line-height: 18px;
}
.found .icon {
    padding-left: 0;
}
.found input {
    font-weight: var(--ui-weight-badge);
    cursor: default;
}
input::-webkit-search-cancel-button {
    appearance: none;
}
input:focus {
    outline: none;
}
.end {
    flex: none;
    display: grid;
}
button,
.spinner {
    grid-area: 1 / 1;
    display: grid;
    place-items: center;
    width: var(--ui-field);
    height: var(--ui-field);
    color: var(--ui-muted);
    visibility: hidden;
    opacity: 0;
    transition:
        visibility var(--ui-swift) var(--ui-ease),
        opacity var(--ui-swift) var(--ui-ease);
}
.shown {
    visibility: visible;
    opacity: 1;
}
button:active {
    opacity: var(--ui-press-fade);
    transition-delay: var(--ui-press-delay);
}
button:focus-visible {
    outline-offset: -2px;
}
</style>
