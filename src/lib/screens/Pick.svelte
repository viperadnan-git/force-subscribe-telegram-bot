<script lang="ts">
import Alert from "$ui/patterns/Alert.svelte";
import ChatChooser from "$ui/patterns/ChatChooser.svelte";
import Footnote from "$ui/patterns/Footnote.svelte";
import Hero from "$ui/patterns/Hero.svelte";
import { toast } from "$ui/patterns/notice.svelte";
import Section from "$ui/patterns/Section.svelte";
import Sheet from "$ui/patterns/Sheet.svelte";
import Icon from "$ui/primitives/Icon.svelte";
import { notify } from "$ui/telegram/haptics";
import * as api from "../api";
import { chatOf } from "../chats.svelte";
import { back, land } from "../nav.svelte";
import { askToMessage, requestChat } from "../telegram";

/** `chatId`: the chat that will ask people to join the one picked. Without it
 * the one picked is a chat to look after. */
let { chatId }: { chatId?: number } = $props();

let error = $state("");
let doing = $state("");
// Telegram's list is said to be open. Some clients never open it and never say
// so, so everything else stays usable, and whatever comes next takes over.
let waiting = $state(false);
let turn = 0;

async function use(ref: string) {
    doing = "Checking that chat";
    if (chatId === undefined) {
        const chat = await api.add(ref);
        chatOf(chat.chatId).take(chat);
        notify("success");
        toast("Added");
        land({ name: "chat", id: chat.chatId });
        askToMessage();
    } else {
        chatOf(chatId).take(await api.addRequired(chatId, ref));
        notify("success");
        toast("Added");
        back();
    }
}

async function begin(work: (current: () => boolean) => Promise<void>) {
    if (doing) return;
    const mine = ++turn;
    const current = () => mine === turn;
    error = "";
    waiting = false;
    try {
        await work(current);
    } catch (e) {
        if (!current()) return;
        error = api.message(e);
        notify("error");
    } finally {
        if (current()) {
            doing = "";
            waiting = false;
        }
    }
}

const pick = (kind: "channel" | "group") =>
    begin(async (current) => {
        doing = "Opening your chats";
        const buttons = await api.pickButtons(
            chatId === undefined ? "protect" : "require",
        );
        doing = "";
        waiting = true;
        const result = await requestChat(buttons[kind]);
        if (!current() || result === "cancelled") return;
        if (result === "unsupported")
            throw new Error(
                "This Telegram app can't open the chat list. Use Link / ID.",
            );
        if (result === "stuck")
            throw new Error(
                "Telegram is still busy with an earlier chat list. Close this app and open it again, or use Link / ID.",
            );
        waiting = false;
        doing = "Waiting for Telegram";
        const picked = await api.picked();
        // Telegram never said whether the list was only closed.
        if (!picked && result === "unknown") return;
        if (!picked)
            throw new Error("Telegram has not told me yet. Try that again.");
        if (picked.error) throw new Error(picked.error);
        await use(String(picked.chatId));
    });

const find = (ref: string) => begin(() => use(ref));
</script>

<Sheet>
    <Hero title={chatId === undefined ? "Add a chat" : "Add a chat to join"}>
        {#snippet media()}
            <Icon name={chatId === undefined ? "allow" : "group"} size={48} />
        {/snippet}
        {#snippet lede()}
            {#if chatId === undefined}
                Choose where people have to join something first. You have to be an
                admin there.
            {:else}
                Choose what people have to join. You have to be an admin there too.
            {/if}
        {/snippet}
    </Hero>

    {#if error}<Alert>{error}</Alert>{/if}

    <Section>
        <ChatChooser lists={["channel", "group"]} onpick={pick} onfind={find} busy={!!doing} />
        {#snippet note()}
            <Footnote>
                <span role="status">
                    {#if doing}
                        {doing}…
                    {:else if waiting}
                        Choose a chat in Telegram's list. If none opened, use Link /
                        ID.
                    {:else}
                        With Channel or Group, Telegram makes me an admin with the
                        rights I need. With a link or ID, do that first.
                    {/if}
                </span>
            </Footnote>
        {/snippet}
    </Section>
</Sheet>
