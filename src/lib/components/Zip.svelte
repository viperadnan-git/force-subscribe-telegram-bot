<script lang="ts">
import type { Snippet } from "svelte";
import { cubicOut } from "svelte/easing";
import { prefersReducedMotion, Tween } from "svelte/motion";
import { OPENING, zip } from "../zip";

let {
    at = 0,
    gap = 0,
    height = 146,
    children,
    inside,
}: {
    /** Where the pull stands, from 0 to 1. Under 0 it is out of sight, and
     * "open" leaves no zip closed. */
    at?: number | "open";
    /** How far it opens above and below its middle, in px. */
    gap?: number;
    height?: number;
    /** On the field over it. */
    children: Snippet;
    /** In the opening. */
    inside?: Snippet;
} = $props();

const PULL = 0.62; // the logo's own pull, made smaller

let width = $state(390);
const x = $derived(at === "open" ? width + OPENING : at * width);
const now = Tween.of(() => ({ x, gap }), {
    easing: cubicOut,
    duration: (from, to) =>
        prefersReducedMotion.current || from.gap + to.gap === 0 ? 0 : 600,
});
const shape = $derived(zip(width, height, now.current.x, now.current.gap));
</script>

<div class="zip" bind:clientWidth={width}>
    <div class="zip-field">{@render children()}</div>
    <div class="seam" style:height="{height}px">
        <svg viewBox="0 0 {width} {height}" aria-hidden="true">
            <path class="cloth" d={shape.field} />
            <path class="gap" d={shape.gap} />
            <path class="teeth" d={shape.teeth} />
            <g
                transform="translate({now.current.x - 316 * PULL} {height / 2 -
                    234 * PULL}) scale({PULL})"
            >
                <path
                    class="pull"
                    d="M288 206Q288 194 300 194H332Q344 194 344 206L338 260Q336 272 324 272H308Q296 272 294 260Z"
                />
                <path
                    class="pull"
                    fill-rule="evenodd"
                    d="M302 264H330L337 326A21 21 0 0 1 295 326ZM316 314a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z"
                />
                <rect class="slot" x="303" y="222" width="26" height="11" rx="5.5" />
            </g>
        </svg>
        {#if inside}<div class="inside">{@render inside()}</div>{/if}
    </div>
</div>

<style>
/* Out to the screen's edges, over its padding. */
.zip {
    margin: calc(-1 * max(var(--ui-screen-start), var(--ui-safe-top)))
        calc(-1 * (var(--ui-safe-right) + var(--ui-gutter))) 0
        calc(-1 * (var(--ui-safe-left) + var(--ui-gutter)));
    overflow: hidden;
}
.zip-field {
    display: grid;
    justify-items: center;
    padding: max(var(--ui-screen-start), var(--ui-safe-top))
        calc(var(--ui-safe-right) + var(--ui-gutter)) 0
        calc(var(--ui-safe-left) + var(--ui-gutter));
    background: var(--zip-field);
    color: var(--zip-ink);
}
.seam {
    position: relative;
    margin-top: -1px; /* or a hairline shows between the two */
}
svg {
    display: block;
    width: 100%;
    height: 100%;
}
.cloth {
    fill: var(--zip-field);
}
.slot {
    fill: var(--zip-slot);
}
.gap {
    fill: var(--zip-gap);
}
.teeth,
.pull {
    fill: var(--zip-teeth);
}
.teeth {
    stroke: var(--zip-teeth);
    stroke-width: 5;
    stroke-linejoin: round;
}
.inside {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 0 var(--ui-gutter);
    color: var(--zip-gap-ink);
    animation: arrive var(--ui-slow) var(--ui-ease-out) 0.25s backwards;
}
@keyframes arrive {
    from {
        opacity: 0;
        transform: scale(0.9);
    }
}
</style>
