<script lang="ts">
import { FSUB } from "$shared/fsub.js";
import { MAX_REQUIRED } from "$shared/rights.js";
import Expand from "$ui/patterns/Expand.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Item from "$ui/patterns/Item.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import AppFooter from "../components/AppFooter.svelte";
import Logo from "../components/Logo.svelte";
import TryIt from "../components/TryIt.svelte";

const QUESTIONS = [
    {
        q: "Someone who has not joined can still post",
        a: "I never check admins, or people you let post without joining. If I lose a right I need, everyone can post until you give it back: the chat then says so in red.",
    },
    {
        q: "Does it count for people already in the group?",
        a: "Yes. I check them the next time they post, and new people already when they join if you switch that on. If someone leaves a chat they had to join, I ask them again.",
    },
    {
        q: "How long does a mute last?",
        a: "Until they join, and 30 days at most. I only lift mutes I made myself.",
    },
    {
        q: "How do I let someone post without joining?",
        a: "Open the group, then People. Find them by name, username or ID.",
    },
    {
        q: "How do I guard a channel?",
        a: "Add it and switch on Approve join requests. Then edit my admin rights in Telegram and turn on Process Join Requests: everyone who wants in now comes to me first. Without that, share the link from the channel's settings, as I can't stop people who come in another way.",
    },
    {
        q: "Which rights do you need?",
        a: "In a group: to delete messages, or to restrict people if you choose Mute. To approve join requests: to add people. In a chat people have to join, being an admin is enough, but if it is private I also need to add people.",
    },
];

const open = $state<Record<string, boolean>>({});
</script>

{#snippet opener(id: string, label: string, description = "")}
    <Row
        {label}
        {description}
        aria-expanded={!!open[id]}
        aria-controls={id}
        onclick={() => (open[id] = !open[id])}
    >
        {#snippet aside()}<Icon name="arrow" size={14} />{/snippet}
    </Row>
{/snippet}

<Sheet>
    <Hero title="Help">
        {#snippet media()}<Logo />{/snippet}
        {#snippet lede()}
            I never check admins, so you can't see what your members see. Try it
            here.
        {/snippet}
    </Hero>

    <Section title="What people see"><TryIt /></Section>

    <Section title="Set it up">
        <Row
            icon="allow"
            label="Add the chat to guard"
            description="A group or channel where you are an admin"
        />
        <Row
            icon="group"
            label="Choose what people have to join"
            description="Up to {MAX_REQUIRED} channels or groups, where you and I are admins"
        />
        <Row
            icon="block"
            label="Choose Delete or Mute"
            description="What happens in a group to someone who has not joined"
        />
    </Section>

    <Section title="Questions">
        {#each QUESTIONS as { q, a }, i (q)}
            {const id = $derived(`answer-${i}`)}
            {@render opener(id, q)}
            <Expand {id} open={!!open[id]}><Footnote>{a}</Footnote></Expand>
        {/each}
    </Section>

    <Section title="Without the app">
        {@render opener("commands", "Commands", "Send them in the group")}
        <Expand id="commands" open={!!open.commands}>
            {#each FSUB as [args, what, or] (args)}
                <Item>
                    <div class="command">
                        <code>/fsub {args}</code>
                        <span>{what}{#if or}, or <code>{or}</code>{/if}</span>
                    </div>
                </Item>
            {/each}
            <Footnote>
                In our chat, name the group or channel first:
                <code>/fsub @chat mute</code>
            </Footnote>
        </Expand>
    </Section>

    <AppFooter />
</Sheet>

<style>
.command {
    display: grid;
    gap: 3px;
    padding: var(--ui-row-block) var(--ui-row-pad);
    color: var(--ui-muted);
    font-size: var(--ui-caption);
    line-height: 18px;
}
code {
    color: var(--ui-accent);
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;
}
</style>
