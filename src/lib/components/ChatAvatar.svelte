<script lang="ts">
import Avatar from "$ui/primitives/Avatar.svelte";
import { photoOf, wantPhoto } from "../photos.svelte";

let {
    chat,
    size,
    photo = true,
}: {
    chat: { chatId: number; title: string };
    size?: string;
    /** Off where the person may not see this chat's photo. */
    photo?: boolean;
} = $props();

$effect(() => {
    if (photo) wantPhoto(chat.chatId);
});
</script>

<Avatar name={chat.title} src={photoOf(chat.chatId)} seed={chat.chatId} {size} />
