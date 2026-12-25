<script lang="ts" module>
import type { IconName } from "../primitives/Icon.svelte";

/** What a list of Telegram's holds: one button cannot mix them. */
export type ListKind = "channel" | "group" | "user" | "bot";

const LISTS: Record<ListKind, { label: string; icon: IconName }> = {
    channel: { label: "Channel", icon: "channel" },
    group: { label: "Group", icon: "group" },
    user: { label: "User", icon: "user" },
    bot: { label: "Bot", icon: "bot" },
};
const FIND = "find";
</script>

<script lang="ts" generics="K extends ListKind">
import { flushSync, tick } from "svelte";
import Choices from "../primitives/Choices.svelte";
import IconButton from "../primitives/IconButton.svelte";
import SearchField from "../primitives/SearchField.svelte";
import { impact } from "../telegram/haptics";

type Find = (input: string) => void;
type Props = {
    /** The name of the way to `onfind`. */
    findLabel?: string;
    /** What it is for, to a screen reader. */
    label?: string;
    /** Looking one up: nothing else can be chosen. */
    busy?: boolean;
    /** A list is open already: the choices wait, a field in use does not. */
    disabled?: boolean;
} & (
    | {
          /** Telegram's own lists to offer, in this order. */
          lists: readonly (K | { kind: K; label: string })[];
          /** Open that list: see requestChat. */
          onpick: (kind: K) => void;
          /** Offers a field too. Gets what was typed, trimmed: a username, a
           * link or an id. */
          onfind?: Find;
      }
    | { lists?: undefined; onpick?: undefined; onfind: Find }
);

let {
    lists = [],
    onpick,
    onfind,
    findLabel = "Link / ID",
    label = "Chat",
    busy = false,
    disabled = false,
}: Props = $props();

const options = $derived([
    ...lists.map((list) => {
        const own = typeof list === "string" ? { kind: list } : list;
        return { value: own.kind, ...LISTS[own.kind], ...own };
    }),
    ...(onfind
        ? [{ value: FIND, label: findLabel, icon: "word" as const }]
        : []),
]);
const onlyField = $derived(!lists.length);
let typing = $state(false);
let value = $state("");
// The choices', so the field that replaces them moves nothing.
let height = $state(0);
let root: HTMLElement;
let field: SearchField | undefined = $state();

function choose(option: string) {
    if (option !== FIND) return onpick?.(option as K);
    impact("soft");
    height = root.offsetHeight;
    // Within the tap, or iOS keeps the keyboard shut.
    flushSync(() => (typing = true));
    field?.focus();
}

async function shut() {
    typing = false;
    await tick();
    root.querySelector<HTMLElement>("button:last-of-type")?.focus();
}

function find() {
    if (value.trim() && !busy) onfind?.(value.trim());
}
</script>

<div bind:this={root}>
    {#if typing || onlyField}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <form
            style:min-height="{height}px"
            onsubmit={(e) => {
                e.preventDefault();
                find();
            }}
            onkeydown={(e) => {
                if (e.key !== "Escape" || onlyField) return;
                // Or a search field empties itself.
                e.preventDefault();
                shut();
            }}
        >
            <div class="field">
                <SearchField
                    bind:this={field}
                    bind:value
                    {label}
                    placeholder="@username, t.me link or ID"
                    status={busy ? "busy" : ""}
                />
            </div>
            {#if value.trim()}
                <IconButton
                    name="arrow-right"
                    label={busy ? "Looking it up" : "Look this up"}
                    variant="normal"
                    disabled={busy}
                    onclick={find}
                />
            {:else if !onlyField}
                <IconButton
                    name="undo"
                    label="Back to the other choices"
                    onclick={shut}
                />
            {/if}
        </form>
    {:else}
        <Choices {options} {label} onpick={choose} disabled={busy || disabled} />
    {/if}
</div>

<style>
form {
    display: flex;
    align-items: center;
    padding-right: var(--ui-row-end);
}
.field {
    flex: 1;
    min-width: 0;
}
</style>
