<script lang="ts">
let { size = "var(--ui-media)" }: { size?: string } = $props();
</script>

<img src="/logo.svg" alt="" style:width={size} style:height={size} />

<style>
img {
    display: block;
    border-radius: 50%;
}
</style>
