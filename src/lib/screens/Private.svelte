<script lang="ts">
import Hero from "$ui/patterns/Hero.svelte";
import Screen from "$ui/patterns/Screen.svelte";
import Button from "$ui/primitives/Button.svelte";
import Logo from "../components/Logo.svelte";
import Zip from "../components/Zip.svelte";
import { project } from "../project";
import { openLink } from "../telegram";
</script>

<Screen>
    <Zip at={0.11}><Logo size="min(236px, 56vw)" /></Zip>
    <Hero title="This bot is private">
        {#snippet lede()}
            Only its owner can use it. If you had chats here, they are paused, not
            deleted. The code is free, so you can run your own.
        {/snippet}
        {#snippet action()}
            <Button
                label="Get the code on GitHub"
                onclick={() => openLink(project.repo)}
            />
        {/snippet}
    </Hero>
</Screen>
