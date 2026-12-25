<script lang="ts">
import type { Snippet } from "svelte";
import type { HTMLButtonAttributes } from "svelte/elements";
import Badge from "../primitives/Badge.svelte";
import Chevron from "../primitives/Chevron.svelte";
import Icon, { type IconName } from "../primitives/Icon.svelte";
import { impact } from "../telegram/haptics";

let {
    label,
    badge,
    aside,
    description = "",
    detail,
    value = "",
    valueTone = "",
    tabular = false,
    strong = false,
    chevron = false,
    tone = "",
    disabled = false,
    icon,
    leading,
    trailing,
    onclick,
    ...aria
}: {
    label: string;
    badge?: string;
    /** Muted, straight after the label: a word, a count and a caret. */
    aside?: Snippet;
    description?: string;
    /** In place of description, for text that changes: see StableText. */
    detail?: Snippet;
    value?: string;
    /** accent: an action rather than a reading. */
    valueTone?: "" | "plain" | "danger" | "accent";
    /** Tabular digits, for a column of numbers. */
    tabular?: boolean;
    /** A name, not a setting. */
    strong?: boolean;
    chevron?: boolean;
    tone?: "" | "accent" | "danger";
    disabled?: boolean;
    icon?: IconName;
    /** In place of icon: an Avatar, a spinner. */
    leading?: Snippet;
    trailing?: Snippet;
    onclick?: () => void;
    /** What the tap opens: rows in an Expand, or a Menu. */
    "aria-expanded"?: boolean;
    "aria-controls"?: string;
    "aria-haspopup"?: HTMLButtonAttributes["aria-haspopup"];
} = $props();

const id = $props.id();
const whole = $derived(!!onclick && !trailing);

function tap() {
    if (aria["aria-expanded"] !== undefined) impact("soft");
    onclick?.();
}
</script>

<svelte:element
    this={whole ? "button" : "div"}
    type={whole ? "button" : undefined}
    role={whole ? "button" : undefined}
    class={["ui-row", tone, { tappable: onclick, chevroned: chevron, disabled }]}
    disabled={whole ? disabled : undefined}
    onclick={whole ? tap : undefined}
    {...whole ? aria : {}}
>
    <!-- A control cannot sit in a button, so the button lies under it. -->
    {#if onclick && trailing}
        <button
            type="button"
            class="hit"
            aria-labelledby="{id}-text {value ? `${id}-value` : ''}"
            {disabled}
            onclick={tap}
            {...aria}
        ></button>
    {/if}
    {#if leading}
        <span class="leading">{@render leading()}</span>
    {:else if icon}
        <span class="leading"><Icon name={icon} size={19} /></span>
    {/if}

    <span class="text" id="{id}-text">
        <span class="heading">
            <span class={["label", { strong }]}>{label}</span>
            {#if badge}<Badge label={badge} />{/if}
            {#if aside}<span class="aside">{@render aside()}</span>{/if}
        </span>
        {#if detail}
            <span class="description">{@render detail()}</span>
        {:else if description}
            <span class="description">{description}</span>
        {/if}
    </span>

    {#if trailing}
        <span class="trailing" inert={disabled && !!onclick}>
            {@render trailing()}
        </span>
    {/if}

    {#if value}
        <span class={["value", valueTone, { tabular }]} id="{id}-value">{value}</span>
    {/if}
    {#if chevron}
        <Chevron accent={valueTone === "accent"} />
    {/if}
</svelte:element>

<style>
.ui-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--ui-inline-gap);
    width: 100%;
    min-height: var(--ui-row);
    padding: var(--ui-row-block) var(--ui-row-text-end) var(--ui-row-block)
        var(--ui-row-pad);
    text-align: left;
}
.ui-row:not(:last-child) {
    margin-bottom: 1px;
}
.ui-row:has(> .value):not(.chevroned),
.ui-row:has(> .trailing:last-child) {
    padding-right: var(--ui-row-end);
}
/* Not over a closed Expand that ends the card: nothing follows. */
.ui-row:not(:last-child, :has(+ :global(.ui-expand:last-child:not(.open)))) {
    box-shadow: 0 1px 0 var(--ui-separator);
}
.ui-row:has(> .trailing:last-child > :global(.ui-toggle:last-child)) {
    padding-right: var(--ui-row-toggle-end);
}
/* A ghost button's glyph stands on it, not its empty disc. */
.ui-row:has(
        > .trailing:last-child > :global(.ui-icon-button.ghost:last-child)
    ) {
    padding-right: calc(
        var(--ui-row-end) - (var(--ui-icon-button) - 20px) / 2
    );
}
.hit {
    position: absolute;
    inset: 0;
}
@media (hover: hover) and (pointer: fine) {
    .tappable:hover:not(.disabled),
    .ui-row:has(
            > .leading > :global(.ui-check),
            > .trailing > :global(.ui-toggle:only-child:enabled),
            > .trailing > :global(.ui-color)
        ):hover {
        background: var(--ui-hover);
    }
}
.tappable:is(
        button:active,
        :has(> .hit:active),
        :global(.ui-pressed *)
    ):not(.disabled) {
    background: var(--ui-hover);
    transition: background-color 0s var(--ui-press-delay);
}
/* A menu's trigger, over the menu's scrim. */
.ui-row[aria-haspopup][aria-expanded="true"] {
    z-index: var(--ui-z-dialog);
    background: var(--ui-open);
}
.disabled > :global(*) {
    opacity: var(--ui-disabled);
}
/* Or a disabled control in it fades twice. */
.disabled > :is(.leading, .trailing) > :global(*) {
    --ui-disabled: 1;
}
.disabled,
.disabled > .hit {
    cursor: default;
}
.leading {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: var(--ui-icon-slot);
    padding: 0 7px 0 1px;
}
.leading:has(> :global(:is(.ui-avatar, .ui-shimmer, .ui-check))) {
    width: auto;
    padding: 0;
}
.text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow-wrap: anywhere;
}
.heading {
    display: flex;
    align-items: center;
    gap: var(--ui-inline-gap);
}
.heading:has(> .aside):not(:has(> .aside > :global(.ui-icon))) {
    padding-left: 2px;
}
.label {
    min-width: 0;
    font-size: var(--ui-body);
    line-height: 20px;
}
.description {
    color: var(--ui-muted);
    font-size: var(--ui-caption);
    line-height: 18px;
}
/* Over the row's tap area, so a link in a description opens. */
.text :global(:is(a, button)) {
    position: relative;
    z-index: var(--ui-z-raised);
}
.strong {
    font-weight: var(--ui-weight-button);
    line-height: 18px;
}
.heading:has(> .strong) + .description {
    line-height: 15px;
}
.aside {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
    color: var(--ui-muted);
    line-height: 20px;
}
.aside:has(> :global(.ui-icon)) {
    flex-shrink: 0;
    font-size: var(--ui-note);
    line-height: calc(10 / 7);
}
.aside > :global(.ui-icon) {
    transition: transform var(--ui-swift) var(--ui-ease);
}
.ui-row:is([aria-expanded="true"], :has(> [aria-expanded="true"]))
    .aside
    > :global(.ui-icon) {
    transform: rotate(180deg);
}
.trailing {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    gap: var(--ui-inline-gap);
}
.hit ~ .trailing {
    position: relative;
}
.ui-row:not(.tappable) > .trailing:has(> :global(.ui-toggle:only-child)) {
    --ui-toggle-position: static;
    --ui-toggle-hit: 0;
}
.value {
    flex-shrink: 0;
    max-width: 50%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ui-muted);
    font-size: var(--ui-body);
    line-height: 20px;
}
.value.tabular {
    font-variant-numeric: tabular-nums;
}
.value.plain {
    color: var(--ui-text);
}
.value.danger {
    color: var(--ui-danger);
}
.value.accent {
    color: var(--ui-accent);
    font-weight: var(--ui-weight-button);
}
.ui-row.accent > .leading,
.ui-row.accent .label {
    color: var(--ui-accent);
}
.ui-row.danger > .leading,
.ui-row.danger .label {
    color: var(--ui-danger);
}
</style>
