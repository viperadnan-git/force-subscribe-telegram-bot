<script lang="ts">
import { plural } from "$shared/text.js";
import Alert from "$ui/patterns/Alert.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import RowSkeleton from "$ui/patterns/RowSkeleton.svelte";
import Screen from "$ui/patterns/Screen.svelte";
import Section from "$ui/patterns/Section.svelte";
import Button from "$ui/primitives/Button.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import { app } from "../chats.svelte";
import AppFooter from "../components/AppFooter.svelte";
import ChatAvatar from "../components/ChatAvatar.svelte";
import Logo from "../components/Logo.svelte";
import Zip from "../components/Zip.svelte";
import { go } from "../nav.svelte";
import type { Summary } from "../types";

function status(chat: Summary) {
    if (chat.problem === "removed") return "I am not in it any more";
    if (chat.problem) return "I am missing a right there";
    if (!chat.enabled) return "Switched off";
    if (!chat.required) return "Nothing to join yet";
    return `Asks for ${plural(chat.required, "chat")}`;
}

const chats = $derived(app.boot.chats);
const empty = $derived(!app.loading && !app.error && !chats.length);
const add = () => go({ name: "pick" });
</script>

<Screen>
    {#if empty}
        <Zip at={0.6} gap={34}><Logo size="min(236px, 56vw)" /></Zip>
        <Hero title="Choose a chat to guard">
            {#snippet lede()}
                People join the channels and groups you name before they can post
                there, or before they get in.
            {/snippet}
            {#snippet action()}<Button label="Add a chat" onclick={add} />{/snippet}
        </Hero>
    {:else}
        <Zip at={-1} height={60}>
            <Hero title="Your chats">
                {#snippet media()}<Logo size="104px" />{/snippet}
                {#snippet lede()}Tap one to choose what people have to join.{/snippet}
            </Hero>
        </Zip>

        {#if app.error}<Alert>{app.error}</Alert>{/if}

        <Section>
            {#if app.loading}
                <RowSkeleton count={3} />
            {:else}
                {#each chats as chat (chat.chatId)}
                    <Row
                        label={chat.title}
                        strong
                        chevron
                        onclick={() => go({ name: "chat", id: chat.chatId })}
                    >
                        {#snippet leading()}<ChatAvatar {chat} />{/snippet}
                        {#snippet detail()}
                            <span class={{ bad: chat.problem }}>{status(chat)}</span>
                        {/snippet}
                    </Row>
                {/each}
            {/if}
            <Row label="Add a chat" tone="accent" onclick={add}>
                {#snippet leading()}<Icon name="plus" size={22} />{/snippet}
            </Row>
        </Section>
    {/if}

    <div class="end">
        <Section>
            <Row
                icon="help"
                label="Help"
                chevron
                onclick={() => go({ name: "help" })}
            />
            {#if app.boot.isOwner}
                <Row
                    icon="gear"
                    label="Bot settings"
                    chevron
                    onclick={() => go({ name: "bot" })}
                />
            {/if}
        </Section>
        <AppFooter />
    </div>
</Screen>

<style>
.bad {
    color: var(--ui-danger);
}
.end {
    display: flex;
    flex-direction: column;
    gap: var(--ui-section-gap);
    margin-top: auto;
}
</style>
