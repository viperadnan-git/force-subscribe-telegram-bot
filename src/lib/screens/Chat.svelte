<script lang="ts">
import { MAX_REQUIRED, PROBLEMS } from "$shared/rights.js";
import { plural } from "$shared/text.js";
import Alert from "$ui/patterns/Alert.svelte";
import { ask } from "$ui/patterns/confirm.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import { toast } from "$ui/patterns/notice.svelte";
import Row from "$ui/patterns/Row.svelte";
import RowSkeleton from "$ui/patterns/RowSkeleton.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Shimmer from "$ui/patterns/Shimmer.svelte";
import Choices from "$ui/primitives/Choices.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import IconButton from "$ui/primitives/IconButton.svelte";
import Toggle from "$ui/primitives/Toggle.svelte";
import { run } from "$ui/telegram/haptics";
import * as api from "../api";
import { app, chatOf, removeChat } from "../chats.svelte";
import ChatAvatar from "../components/ChatAvatar.svelte";
import { back, go } from "../nav.svelte";
import { copyText, onReturn } from "../telegram";
import { isChannel, kindOf, type Required } from "../types";

let { id }: { id: number } = $props();

const held = $derived(chatOf(id));
const chat = $derived(held.chat);
// What the list knows of it is enough to lay the page out.
const known = $derived(chat ?? app.boot.chats.find((c) => c.chatId === id));
const count = $derived(
    chat ? chat.required.length : ((known?.required as number) ?? 0),
);
let removing = $state(false);
// Redraws the switch after its question, whose answer may be no.
let asked = $state(0);

$effect(() => {
    held.look();
    // They may be back from giving me the right I asked for.
    return onReturn(() => held.look());
});

const ACTIONS = [
    { value: "delete", label: "Delete the post", icon: "trash" },
    { value: "mute", label: "Mute them", icon: "block" },
] as const;

async function drop(required: Required) {
    const yes = await ask(
        `Stop asking for ${required.title}?`,
        "People can post without joining it.",
        "Stop asking",
    );
    if (yes) held.drop(required.chatId);
}

async function setRequests(on: boolean) {
    const yes = on
        ? await ask(
              "Approve join requests?",
              "Whoever uses my link gets in by themselves once they have joined your chats. Until then their request waits.",
              "Approve",
              false,
          )
        : await ask(
              "Stop approving join requests?",
              "New requests wait for an admin. My link stays the same if you switch this on again.",
              "Stop",
          );
    if (yes) held.save({ requests: on });
}

async function copy(link: string) {
    if (await copyText(link)) toast("Copied");
}

async function remove() {
    const yes = await ask(
        `Remove ${known?.title ?? "this chat"}?`,
        "I forget its settings and unmute everyone I muted there. You can add it again.",
        "Remove",
    );
    if (!yes) return;
    removing = true;
    try {
        await run(() => removeChat(id));
        back();
        toast("Removed");
    } catch (error) {
        held.error = api.message(error);
        toast("Not removed", "danger");
    } finally {
        removing = false;
    }
}
</script>

<Sheet label="Chat settings">
    {#if known}
        <Hero title={known.title}>
            {#snippet media()}
                <ChatAvatar chat={known} size="var(--ui-avatar-lg)" />
            {/snippet}
            {#snippet lede()}
                {#if count}
                    People join {plural(count, "chat")} before they
                    {isChannel(known) ? "get in" : "can post"}.
                {:else}
                    Add a chat that people have to join.
                {/if}
            {/snippet}
        </Hero>
    {/if}

    {#if held.error}<Alert>{held.error}</Alert>{/if}
    {#if known?.problem}
        <Alert>{PROBLEMS[known.problem]}</Alert>
    {:else if chat?.paused}
        <Alert tone="info">
            Paused: only the owner of this bot can use it now.
        </Alert>
    {/if}

    {#if known}
        <Section title="People have to join">
            {#if chat}
                {#each chat.required as required (required.chatId)}
                    <Row label={required.title} strong>
                        {#snippet leading()}<ChatAvatar chat={required} />{/snippet}
                        {#snippet detail()}
                            {#if required.problem}
                                <span class="bad">
                                    {required.problem === "no_link"
                                        ? "I need the right to add people there"
                                        : "I am no admin there, so I skip it"}
                                </span>
                            {:else if required.username}
                                @{required.username}
                            {:else}
                                Private {kindOf(required)}
                            {/if}
                        {/snippet}
                        {#snippet trailing()}
                            <IconButton
                                name="close"
                                label="Stop asking for {required.title}"
                                onclick={() => drop(required)}
                            />
                        {/snippet}
                    </Row>
                {/each}
            {:else}
                <RowSkeleton {count} />
            {/if}
            {#if count < MAX_REQUIRED}
                <Row
                    label="Add a chat to join"
                    tone="accent"
                    onclick={() => go({ name: "require", id })}
                >
                    {#snippet leading()}<Icon name="plus" size={22} />{/snippet}
                </Row>
            {/if}
        </Section>

        {#if !isChannel(known)}
            <Section title="When someone has not joined">
                <Choices
                    label="When someone has not joined"
                    options={ACTIONS}
                    value={known.action}
                    onpick={(action) =>
                        held.save({ action: action as "delete" | "mute" })}
                    disabled={!chat}
                />
                <Toggle
                    row
                    label="Check people when they join"
                    description={known.action === "mute"
                        ? "Mute them until they have joined your chats"
                        : "Show them where to join before they post"}
                    checked={known.onJoin}
                    disabled={!chat}
                    onchange={(onJoin) => held.save({ onJoin })}
                />
                {#snippet note()}
                    <Footnote>
                        {#if known.action === "mute"}
                            They stay muted until they join, and see where to join
                            under their post. I never touch a mute an admin made.
                        {:else}
                            Only they see where to join. After that, they send their
                            post again.
                        {/if}
                    </Footnote>
                {/snippet}
            </Section>
        {/if}

        <Section title="Settings">
            <Toggle
                row
                label="On"
                description={known.enabled
                    ? "I check people here"
                    : "Everyone can post, and I approve nobody"}
                checked={known.enabled}
                disabled={!chat}
                onchange={(enabled) => held.save({ enabled })}
            />
            <Row label="Approve join requests" disabled={!chat}>
                {#snippet detail()}
                    {known.requests
                        ? "People get in once they have joined"
                        : "Requests wait for an admin"}
                {/snippet}
                {#snippet trailing()}
                    {#key asked}
                        <Toggle
                            label="Approve join requests"
                            checked={known.requests}
                            disabled={!chat}
                            onchange={async (on) => {
                                await setRequests(on);
                                asked++;
                            }}
                        />
                    {/key}
                {/snippet}
            </Row>
            {#if known.requests}
                <Row label="Join page" value={chat ? (chat.isGuard ? "On" : "Off") : ""}>
                    {#snippet detail()}
                        {#if chat?.isGuard}
                            Whoever wants in sees at once where to join
                        {:else if chat}
                            Edit my admin rights in Telegram and turn on Process
                            Join Requests
                        {:else}<Shimmer width="180px" height="var(--ui-caption)" />{/if}
                    {/snippet}
                </Row>
                {const link = $derived(chat?.joinLink)}
                <Row
                    label="Copy the link to share"
                    disabled={!link}
                    onclick={() => link && copy(link)}
                >
                    {#snippet detail()}
                        {#if link}{link.replace("https://", "")}
                        {:else if chat}Being made
                        {:else}<Shimmer width="140px" height="var(--ui-caption)" />{/if}
                    {/snippet}
                </Row>
            {/if}
        </Section>

        <Section>
            {#if !isChannel(known)}
                <Row
                    icon="group"
                    label="People"
                    value={chat?.muted ? `${chat.muted} muted` : ""}
                    chevron
                    onclick={() => go({ name: "people", id })}
                />
            {/if}
            <Row
                icon="trash"
                label={removing ? "Removing" : "Remove this chat"}
                tone="danger"
                disabled={removing}
                onclick={remove}
            />
        </Section>
    {:else if !held.error}
        <Hero title="Chat settings">
            {#snippet media()}
                <Shimmer
                    width="var(--ui-avatar-lg)"
                    height="var(--ui-avatar-lg)"
                    radius="50%"
                />
            {/snippet}
            {#snippet lede()}Looking it up{/snippet}
        </Hero>
        <Section title="People have to join"><RowSkeleton count={2} /></Section>
    {/if}
</Sheet>

<style>
.bad {
    color: var(--ui-danger);
}
</style>
