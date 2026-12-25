<script lang="ts">
import type { InlineButton } from "$ui/patterns/keyboard";
import Message from "$ui/patterns/Message.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import TextButton from "$ui/primitives/TextButton.svelte";

// A member's side of it, which an admin never gets to see. The bot's words are
// those of tgcloud/lib/gate.js.
type Step = "start" | "asked" | "early" | "joined" | "posted";

let step = $state<Step>("start");

const SAYS: Record<Step, string> = {
    start: "You are Sam, who has not joined your channel. Send the message.",
    asked: "Your message is gone, and only you see this. Join the channel.",
    early: "Not yet. Join Your channel, then tap again.",
    joined: "I saw you join. Send it again.",
    posted: "This time it stays.",
};
const JOIN: InlineButton = { text: "Join Your channel", style: "primary" };
const KEYBOARD = [[JOIN], [{ text: "I have joined", style: "success" }]] as const;

const stopped = $derived(step === "asked" || step === "early");
const sendable = $derived(step === "start" || step === "joined");
</script>

<div class="try">
    <div class="chat">
        {#if stopped}
            <div class="arrive">
                <Message
                    keyboard={KEYBOARD}
                    onpress={(button) => {
                        step = button === JOIN ? "joined" : "early";
                    }}
                >
                    <b>Sam</b>, join this chat to post here.
                </Message>
            </div>
        {:else if step === "joined"}
            <div class="arrive">
                <Message>
                    You can post now. If I deleted your message, send it again.
                </Message>
            </div>
        {:else if step === "posted"}
            <div class="arrive"><Message own>Hi everyone!</Message></div>
        {/if}
    </div>

    <div class="field">
        <span class={{ empty: !sendable }}>
            {sendable ? "Hi everyone!" : "Message"}
        </span>
        <IconButton
            name="arrow-right"
            label="Send"
            disabled={!sendable}
            onclick={() => (step = step === "start" ? "asked" : "posted")}
        />
    </div>

    <div class="says">
        <p role="status">{SAYS[step]}</p>
        {#if step === "posted"}
            <TextButton label="Start again" onclick={() => (step = "start")} />
        {/if}
    </div>
</div>

<style>
p {
    margin: 0;
}
.try {
    padding: var(--ui-row-pad);
}
/* As tall as its tallest step, so nothing below it moves. */
.chat {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    min-height: 118px;
}
.arrive {
    animation: arrive var(--ui-swift) var(--ui-ease-out);
}
b {
    color: var(--ui-accent);
    font-weight: var(--ui-weight-button);
}
.field {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: var(--ui-field);
    margin-top: var(--ui-gap);
    padding: 0 4px 0 var(--ui-field-inset);
    border-radius: var(--ui-r-field);
    background: var(--ui-inset);
    font-size: var(--ui-body);
}
.empty {
    color: var(--ui-muted);
}
.says {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--ui-inline-gap);
    min-height: 36px;
    margin-top: var(--ui-gap);
    color: var(--ui-muted);
    font-size: var(--ui-note);
    line-height: 18px;
    white-space: nowrap;
}
.says p {
    white-space: normal;
}
@keyframes arrive {
    from {
        opacity: 0;
        transform: translateY(8px);
    }
}
</style>
