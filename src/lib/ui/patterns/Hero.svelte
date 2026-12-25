<script lang="ts">
import type { Snippet } from "svelte";
import Badge from "../primitives/Badge.svelte";
import { titleId } from "./layer";

let {
    title,
    tag,
    subtitle,
    media,
    lede,
    action,
}: {
    title?: string;
    /** A word raised beside the title, like "beta". */
    tag?: string;
    subtitle?: string;
    /** A picture of --ui-media, or an Icon of 48. */
    media?: Snippet;
    lede?: Snippet;
    action?: Snippet;
} = $props();

const id = titleId();
</script>

<div class="ui-hero">
    {#if media}<div class="media">{@render media()}</div>{/if}
    {#if title}
        <h1 {id}>
            {title}{#if tag}<span class="tag"
                    ><Badge label={tag} variant="super" /></span
                >{/if}
        </h1>
    {/if}
    {#if subtitle}<p>{subtitle}</p>{/if}
    {#if lede}<p>{@render lede()}</p>{/if}
    {#if action}<div class="action">{@render action()}</div>{/if}
</div>

<style>
.ui-hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 21px 12px;
    text-align: center;
}
.ui-hero:not(:last-child) {
    padding-bottom: calc(21px - var(--ui-section-gap));
}
.media {
    align-self: stretch;
    display: flex;
    align-items: center;
    min-height: var(--ui-media);
    justify-content: center;
    margin-bottom: 20px;
    color: var(--ui-accent);
}
h1 {
    margin: 0;
    max-width: 80vw;
    font-family: var(--ui-font-title);
    font-size: var(--ui-title);
    font-weight: var(--ui-weight-title);
    line-height: 30px;
    overflow-wrap: anywhere;
}
.tag {
    position: absolute;
    display: inline-flex;
    margin-left: 4px;
}
p {
    margin: 4px 0 0;
    max-width: 312px;
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 17px;
    text-wrap: pretty;
    overflow-wrap: anywhere;
}
.action {
    margin-top: 28px;
}
.media + .action {
    margin-top: 0;
}
</style>
