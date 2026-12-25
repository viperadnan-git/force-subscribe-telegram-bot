<script lang="ts">
import Dialog from "$ui/patterns/Dialog.svelte";
import Layer from "$ui/patterns/Layer.svelte";
import Toast from "$ui/patterns/Toast.svelte";
import { app, load } from "./lib/chats.svelte";
import { back, go, nav, open } from "./lib/nav.svelte";
import { href } from "./lib/router";
import Bot from "./lib/screens/Bot.svelte";
import Chat from "./lib/screens/Chat.svelte";
import Help from "./lib/screens/Help.svelte";
import Home from "./lib/screens/Home.svelte";
import Join from "./lib/screens/Join.svelte";
import People from "./lib/screens/People.svelte";
import Pick from "./lib/screens/Pick.svelte";
import Private from "./lib/screens/Private.svelte";
import {
    backButton,
    headerColor,
    init,
    onBackButton,
    onReturn,
    onSettingsButton,
    settingsButton,
} from "./lib/telegram";

open();
// Someone asking to join a chat sees one page of this app, and is not a user
// of it.
const joining = nav.stack[0].name === "join";
if (!joining) {
    load();
    onReturn(load);
}

const top = $derived(nav.stack[nav.stack.length - 1]);
onBackButton(back);
onSettingsButton(() => {
    if (top.name !== "bot") go({ name: "bot" });
});
$effect(() => backButton(nav.stack.length > 1 && !app.locked));
$effect(() => settingsButton(app.boot.isOwner));

init();

const zipped = $derived(joining || app.locked || top.name === "home");
$effect(() => headerColor(zipped ? "--zip-field" : undefined));
</script>

{#if app.locked}
    <Private />
{:else}
    <!-- All stay mounted, so each keeps its scroll; only the top takes input. -->
    {#each nav.stack as loc, i (`${i}:${href(loc)}`)}
        <Layer covered={i < nav.stack.length - 1}>
            {#if loc.name === "home"}<Home />
            {:else if loc.name === "pick"}<Pick />
            {:else if loc.name === "require"}<Pick chatId={loc.id} />
            {:else if loc.name === "bot"}<Bot />
            {:else if loc.name === "help"}<Help />
            {:else if loc.name === "chat"}<Chat id={loc.id} />
            {:else if loc.name === "people"}<People id={loc.id} />
            {:else if loc.name === "join"}<Join id={loc.id} />{/if}
        </Layer>
    {/each}
{/if}

<Dialog />
<Toast />
