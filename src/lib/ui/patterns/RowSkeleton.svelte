<script lang="ts">
import Item from "./Item.svelte";
import Shimmer from "./Shimmer.svelte";

let { count = 1 }: { count?: number } = $props();

const WIDTHS = ["52%", "38%", "61%"];
</script>

{#each { length: count } as _, i}
    <Item>
        <div class="ui-row-skeleton" aria-hidden="true">
            <Shimmer width="var(--ui-avatar)" height="var(--ui-avatar)" radius="50%" />
            <span class="text">
                <Shimmer width={WIDTHS[i % WIDTHS.length]} height="var(--ui-body)" />
                <Shimmer width="28%" height="var(--ui-caption)" />
            </span>
        </div>
    </Item>
{/each}

<style>
/* As high as a Row with an Avatar, whose two lines are shorter than it. */
.ui-row-skeleton {
    display: flex;
    align-items: center;
    gap: var(--ui-inline-gap);
    padding: var(--ui-row-block) var(--ui-row-pad);
}
.text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
}
</style>
