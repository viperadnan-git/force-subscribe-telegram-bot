<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import MainButton from "$ui/patterns/MainButton.svelte";
import Row from "$ui/patterns/Row.svelte";
import RowSkeleton from "$ui/patterns/RowSkeleton.svelte";
import Screen from "$ui/patterns/Screen.svelte";
import Section from "$ui/patterns/Section.svelte";
import Shimmer from "$ui/patterns/Shimmer.svelte";
import Avatar from "$ui/primitives/Avatar.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import { notify } from "$ui/telegram/haptics";
import * as api from "../api";
import ChatAvatar from "../components/ChatAvatar.svelte";
import Zip from "../components/Zip.svelte";
import { onReturn, openTelegramLink, webApp } from "../telegram";
import type { JoinState } from "../types";

let { id }: { id: number } = $props();

let room = $state<JoinState | null>(null);
let missing = $state<number[] | null>(null);
let error = $state("");
let checking = $state(false);
let closed = $state(false);

const inside = $derived(!!room?.done);
const total = $derived(room?.required.length ?? 0);
const has = (chatId: number) =>
    inside || (!!missing && !missing.includes(chatId));
const joined = $derived(
    room?.required.filter((chat) => has(chat.chatId)).length ?? 0,
);

async function check(tapped = false) {
    if (checking || inside || closed) return;
    checking = true;
    try {
        const answer = await api.enter(id);
        error = "";
        missing = answer.missing;
        if (answer.state === "closed") {
            closed = true;
            error = "This request is not open any more. Ask to join again.";
        } else if (answer.state === "in" && room) room.done = true;
        if (inside) notify("success");
        else if (tapped) {
            notify("warning");
            error ||= "Not yet. Join what still says Join, then tap again.";
        }
    } catch (e) {
        error = api.message(e);
    } finally {
        checking = false;
    }
}

$effect(() => {
    api.joinState(id)
        .then((state) => {
            room = state;
            if (!state.done) check();
        })
        .catch((e) => {
            error = api.message(e);
            closed = true;
        });
    // Back from joining one.
    return onReturn(() => check());
});

function enterChat() {
    if (room?.url) openTelegramLink(room.url);
    webApp?.close();
}
</script>

{#snippet photo(size: string)}
    {#if room}
        <Avatar
            name={room.title}
            src={room.photo ?? undefined}
            seed={room.chatId}
            {size}
        />
    {/if}
{/snippet}

{#snippet media()}
    <div class="media">
        {#if inside}<Icon name="check" size={64} />
        {:else if room}{@render photo("92px")}
        {:else if closed}<Icon name="lock" size={64} />
        {:else}<Shimmer width="92px" height="92px" radius="50%" />{/if}
    </div>
{/snippet}

{#snippet opened()}
    {@render photo("var(--ui-avatar-lg)")}
    <div class="name">
        <b>{room?.title}</b>
        <span>{room?.kind === "channel" ? "Channel" : "Group"}</span>
    </div>
{/snippet}

<Screen>
    <Zip
        at={inside ? "open" : 0.1 + 0.65 * (total ? joined / total : 0)}
        gap={inside ? 56 : 30}
        inside={inside ? opened : undefined}
    >
        <!-- One line under the title in every state, so the zip stays put. -->
        <Hero title={inside ? "You are in" : (room?.title ?? "Join first")} {media}>
            {#snippet lede()}
                {#if inside}Your request was approved.
                {:else if room}
                    Join {total === 1 ? "this chat" : `these ${total} chats`} to get into
                    the {room.kind}.
                {:else if closed}{error}
                {:else}Looking it up{/if}
            {/snippet}
        </Hero>
    </Zip>

    {#if error && !closed}<Alert tone="info">{error}</Alert>{/if}

    {#if !closed}
        <Section>
            {#each room?.required ?? [] as chat (chat.chatId)}
                <Row
                    label={chat.title}
                    strong
                    description={chat.kind === "channel" ? "Channel" : "Group"}
                    value={has(chat.chatId) ? "Joined" : "Join"}
                    valueTone={has(chat.chatId) ? "" : "accent"}
                    onclick={() => openTelegramLink(chat.url)}
                >
                    {#snippet leading()}<ChatAvatar {chat} photo={false} />{/snippet}
                </Row>
            {:else}
                <RowSkeleton count={2} />
            {/each}
            {#snippet note()}
                {#if missing && !inside && total > 1}
                    <Footnote>{joined} of {total} joined</Footnote>
                {/if}
            {/snippet}
        </Section>
    {/if}

    {#if inside && room}
        <MainButton
            label={room.url ? `Open the ${room.kind}` : "Close"}
            onclick={enterChat}
        />
    {:else if room && !closed}
        <MainButton
            label={checking ? "Checking" : "I have joined"}
            disabled={checking}
            onclick={() => check(true)}
        />
    {/if}
</Screen>

<style>
.media {
    display: grid;
    place-items: center;
    height: 92px;
}
.name {
    display: grid;
    min-width: 0;
}
b {
    font-size: var(--ui-heading);
    line-height: 26px;
    overflow-wrap: anywhere;
}
</style>
