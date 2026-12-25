<script lang="ts">
let {
    label,
    variant = "filled",
}: {
    label: string;
    /** super: plain muted text raised beside a title. */
    variant?: "filled" | "super";
} = $props();
</script>

<span class="ui-badge {variant}">{label}</span>

<style>
.ui-badge {
    display: inline-block;
    flex-shrink: 0;
    white-space: nowrap;
}
.filled {
    padding: 2px 5px 1px;
    border-radius: var(--ui-r-badge);
    background: var(--ui-button-bg);
    color: var(--ui-on-accent);
    font-size: var(--ui-badge);
    font-weight: var(--ui-weight-badge);
    line-height: 14px;
}
.super {
    color: var(--ui-muted);
    font-size: 0.7em;
    font-weight: 400;
    line-height: 18px;
    vertical-align: top;
}
</style>
