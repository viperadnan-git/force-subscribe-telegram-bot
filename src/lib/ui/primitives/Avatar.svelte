<script lang="ts" module>
const segmenter =
    typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : null;

/** First grapheme: a leading emoji must not be cut in half. */
const lead = (word: string) =>
    segmenter
        ? ([...segmenter.segment(word)][0]?.segment ?? "")
        : ([...word][0] ?? "");
</script>

<script lang="ts">
import { bareId } from "../telegram";

let {
    name,
    src,
    seed = 0,
    size = "var(--ui-avatar)",
}: {
    name: string;
    src?: string;
    /** Picks the colour behind the letter: the chat's or person's id, as the
     * Bot API gives it. */
    seed?: number;
    /** Any CSS length. */
    size?: string;
} = $props();

let failed = $state<string>();
const photo = $derived(src === failed ? undefined : src);
</script>

<span
    class="ui-avatar"
    style:--size={size}
    style:background={photo
        ? undefined
        : `var(--ui-peer-${(bareId(seed) % 7) + 1})`}
    aria-hidden="true"
>
    {#if photo}
        <img src={photo} alt="" onerror={() => (failed = photo)} />
    {:else}
        {lead(name.trim()).toUpperCase()}
    {/if}
</span>

<style>
.ui-avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    overflow: hidden;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    color: var(--ui-on-peer);
    font-size: calc(var(--size) * 0.42);
    font-weight: var(--ui-weight-button);
    line-height: 1;
}
img {
    width: 100%;
    height: 100%;
    object-fit: cover;
}
</style>
