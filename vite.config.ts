import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
    plugins: [svelte()],
    resolve: {
        alias: {
            $ui: fileURLToPath(new URL("./src/lib/ui", import.meta.url)),
            // Shared with the bot, so the two cannot drift.
            $shared: fileURLToPath(
                new URL("./tgcloud/lib/shared", import.meta.url),
            ),
        },
    },
    build: { outDir: "dist", emptyOutDir: true },
});
