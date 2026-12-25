<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import { ask } from "$ui/patterns/confirm.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import Row from "$ui/patterns/Row.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Choices from "$ui/primitives/Choices.svelte";
import { app, setPrivate } from "../chats.svelte";
import Logo from "../components/Logo.svelte";

const AUDIENCES = [
    { value: "all", label: "Everyone", icon: "group" },
    { value: "me", label: "Only me", icon: "user" },
] as const;

async function choose(on: boolean) {
    const yes = on
        ? await ask(
              "Make this bot private?",
              "Nobody else can use it. I stop checking people in their chats, and unmute whoever I muted there.",
              "Private",
          )
        : await ask(
              "Open this bot to everyone?",
              "Anyone can use it, and chats that were paused start again.",
              "Everyone",
              false,
          );
    if (yes) await setPrivate(on);
}
</script>

<Sheet>
    <Hero title="@{app.boot.username}">
        {#snippet media()}<Logo />{/snippet}
        {#snippet lede()}You run this bot. Only you see this page.{/snippet}
    </Hero>

    {#if app.error}<Alert>{app.error}</Alert>{/if}

    <Section title="Who can use it">
        <Choices
            label="Who can use it"
            options={AUDIENCES}
            value={app.boot.private ? "me" : "all"}
            onpick={(value) => choose(value === "me")}
        />
        {#snippet note()}
            <Footnote>
                {#if app.boot.private}
                    Other people's chats are paused, not deleted.
                {:else}
                    Anyone can use it for chats they are an admin of, and sees only
                    those.
                {/if}
            </Footnote>
        {/snippet}
    </Section>

    <Section title="In our chat">
        <Row icon="channel" label="Write to everyone">
            {#snippet detail()}
                Reply to your message with <b>/broadcast</b>
            {/snippet}
        </Row>
        <Row icon="transfer" label="Hand the bot over">
            {#snippet detail()}
                Send <b>/transfer</b> and the person's ID
            {/snippet}
        </Row>
        <Row icon="key" label="Take it back">
            {#snippet detail()}
                Send <b>/claim</b> and its token from @BotFather
            {/snippet}
        </Row>
        {#snippet note()}
            <Footnote>
                Whoever has the token can always take the bot back, so keep it safe.
            </Footnote>
        {/snippet}
    </Section>
</Sheet>

<style>
b {
    color: var(--ui-accent);
    font-weight: var(--ui-weight-button);
}
</style>
