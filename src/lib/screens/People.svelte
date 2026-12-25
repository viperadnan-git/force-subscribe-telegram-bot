<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import { ask } from "$ui/patterns/confirm.svelte";
import Expand from "$ui/patterns/Expand.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Item from "$ui/patterns/Item.svelte";
import { toast } from "$ui/patterns/notice.svelte";
import Row from "$ui/patterns/Row.svelte";
import RowSkeleton from "$ui/patterns/RowSkeleton.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Avatar from "$ui/primitives/Avatar.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import SearchField from "$ui/primitives/SearchField.svelte";
import TextButton from "$ui/primitives/TextButton.svelte";
import { run } from "$ui/telegram/haptics";
import * as api from "../api";
import { app, chatOf } from "../chats.svelte";
import type { Person } from "../types";

let { id }: { id: number } = $props();

const held = $derived(chatOf(id));
const title = $derived(
    app.boot.chats.find((c) => c.chatId === id)?.title ?? "this group",
);

let people = $state<Person[] | null>(null);
let more = $state(false);
let search = $state("");
let shown = $state(""); // the search that `people` answers
let error = $state("");
let opened = $state<number | null>(null);
let working = $state(false);
let asked = 0;

async function find(text: string) {
    const mine = ++asked;
    try {
        const answer = await api.people(id, text);
        if (mine !== asked) return;
        people = answer.people;
        more = answer.more;
        shown = text;
        error = "";
    } catch (e) {
        if (mine !== asked) return;
        error = api.message(e);
        people ??= [];
    }
}

$effect(() => {
    const text = search.trim();
    const timer = setTimeout(() => find(text), text ? 350 : 0);
    return () => clearTimeout(timer);
});

const nameOf = (person: Person) =>
    person.name ?? (person.username ? `@${person.username}` : "Someone");
const stateOf = (person: Person) =>
    person.allowed
        ? "Can post without joining"
        : person.muted
          ? "Muted until they join"
          : "Has to join like everyone";

async function change(
    person: Person,
    next: Partial<Person>,
    send: () => Promise<{ muted: number }>,
    done: string,
) {
    working = true;
    toast("Saving", "busy");
    // An answer still under way would show them as they were.
    asked++;
    try {
        const { muted } = await run(send);
        people =
            people?.map((p) =>
                p.userId === person.userId ? { ...p, ...next } : p,
            ) ?? null;
        held.setMuted(muted);
        opened = null;
        error = "";
        toast(done);
    } catch (e) {
        error = api.message(e);
        toast("Not saved", "danger");
    } finally {
        working = false;
    }
}

const unmute = (person: Person) =>
    change(
        person,
        { muted: false },
        () => api.unmute(id, person.userId),
        "Unmuted",
    );
const allow = (person: Person, on: boolean) =>
    change(
        person,
        on ? { allowed: true, muted: false } : { allowed: false },
        () => api.setAllowed(id, person.userId, on),
        "Saved",
    );

async function unmuteAll() {
    const yes = await ask(
        "Unmute everyone?",
        "I lift every mute I made here. Whoever has not joined is muted again when they post.",
        "Unmute all",
        false,
    );
    if (!yes) return;
    try {
        await run(() => api.unmute(id));
        toast("Unmuting everyone");
        people = people?.map((p) => ({ ...p, muted: false })) ?? null;
        held.setMuted(0);
    } catch (e) {
        error = api.message(e);
    }
}
</script>

<Sheet>
    <Hero title="People">
        {#snippet media()}<Icon name="group" size={48} />{/snippet}
        {#snippet lede()}
            Who I muted in {title}, and who can post there without joining.
        {/snippet}
    </Hero>

    {#if error}<Alert>{error}</Alert>{/if}

    <Section>
        <SearchField
            bind:value={search}
            label="Find someone"
            placeholder="Name, @username or ID"
        />
        {#snippet note()}
            <Footnote>
                Someone who is not on the list is found by their full @username, once
                I have seen them, or by their ID.
            </Footnote>
        {/snippet}
    </Section>

    <Section title={shown ? "Found" : "On the list"}>
        {#snippet trailing()}
            {#if held.chat?.muted}
                <TextButton label="Unmute everyone" onclick={unmuteAll} />
            {/if}
        {/snippet}
        {#if !people}
            <RowSkeleton count={Math.min(held.chat?.muted || 1, 5)} />
        {:else}
            {#each people as person (person.userId)}
                {const open = $derived(opened === person.userId)}
                <Row
                    label={nameOf(person)}
                    strong
                    description={stateOf(person)}
                    aria-expanded={open}
                    aria-controls="person-{person.userId}"
                    onclick={() => (opened = open ? null : person.userId)}
                >
                    {#snippet leading()}
                        <Avatar name={nameOf(person)} seed={person.userId} />
                    {/snippet}
                    {#snippet aside()}<Icon name="arrow" size={16} />{/snippet}
                </Row>
                <Expand id="person-{person.userId}" {open}>
                    {#if person.muted}
                        <Row
                            icon="undo"
                            label="Unmute"
                            tone="accent"
                            disabled={working}
                            onclick={() => unmute(person)}
                        />
                    {/if}
                    <Row
                        icon={person.allowed ? "block" : "allow"}
                        label={person.allowed
                            ? "Ask them to join again"
                            : "Let them post without joining"}
                        tone="accent"
                        disabled={working}
                        onclick={() => allow(person, !person.allowed)}
                    />
                    <Row
                        icon="user"
                        label="ID {person.userId}"
                        value={person.username ? `@${person.username}` : ""}
                    />
                </Expand>
            {:else}
                <Item>
                    <p>
                        {shown
                            ? "Nobody here goes by that."
                            : "Nobody is muted, and everyone has to join."}
                    </p>
                </Item>
            {/each}
        {/if}
        {#snippet note()}
            {#if more}
                <Footnote>These are the first ones. Search to find the others.</Footnote>
            {/if}
        {/snippet}
    </Section>
</Sheet>

<style>
p {
    margin: 0;
    padding: var(--ui-row-block) var(--ui-row-pad);
    color: var(--ui-muted);
}
</style>
