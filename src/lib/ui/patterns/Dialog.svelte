<script lang="ts">
import Button from "../primitives/Button.svelte";
import { dialog } from "./confirm.svelte";

// Driven by confirm.svelte.ts. showModal() brings Escape and the focus trap.
const req = $derived(dialog.current);

let el: HTMLDialogElement | undefined = $state();

$effect(() => {
    if (req && el && !el.open) el.showModal();
});

// Closed before it is removed, which gives the focus back.
function settle(ok: boolean) {
    el?.close();
    req?.settle(ok);
}
</script>

{#if req}
    <!-- biome-ignore lint/a11y/useKeyWithClickEvents: Escape cancels it, through oncancel -->
    <dialog
        bind:this={el}
        class="ui-dialog"
        aria-label={req.title}
        oncancel={() => settle(false)}
        onclick={(e) => e.target === el && settle(false)}
    >
        <div class="panel">
            <h2>{req.title}</h2>
            {#each req.body as line}<p>{line}</p>{/each}
            <div class="actions">
                {#if req.cancellable}
                    <Button
                        label="Cancel"
                        tone="quiet"
                        onclick={() => settle(false)}
                    />
                {/if}
                <Button
                    label={req.confirmLabel ?? "OK"}
                    tone={req.destructive ? "danger" : "accent"}
                    onclick={() => settle(true)}
                />
            </div>
        </div>
    </dialog>
{/if}

<style>
/* The whole viewport, so a tap outside the panel lands on it. */
.ui-dialog {
    position: fixed;
    inset: 0;
    z-index: var(--ui-z-dialog);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: calc(var(--ui-safe-top) + var(--ui-gutter))
        calc(var(--ui-safe-right) + var(--ui-gutter))
        calc(var(--ui-safe-bottom) + var(--ui-gutter))
        calc(var(--ui-safe-left) + var(--ui-gutter));
    border: 0;
    background: var(--ui-scrim);
    color: inherit;
    overscroll-behavior: contain;
}
.ui-dialog::backdrop {
    background: none;
}
.panel {
    width: 100%;
    max-width: 420px;
    max-height: 100%;
    overflow-y: auto;
    padding: var(--ui-row-pad);
    border-radius: var(--ui-r-card);
    background: var(--ui-card);
    animation: rise var(--ui-slow) var(--ui-ease-sheet);
}
h2 {
    margin: 0;
    font-size: var(--ui-heading);
    font-weight: var(--ui-weight-heading);
    line-height: 28px;
    overflow-wrap: anywhere;
}
p {
    margin: 8px 0 0;
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 18px;
    overflow-wrap: anywhere;
}
.actions {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: var(--ui-gap);
    margin-top: 18px;
}
@keyframes rise {
    from {
        transform: translateY(16px);
        opacity: 0;
    }
}
</style>
