type Tone = "" | "success" | "danger" | "busy";

export const toasts = $state<{ current: { text: string; tone: Tone } | null }>({
    current: null,
});

let timer: ReturnType<typeof setTimeout>;

/** Shows for two seconds, or until the next one replaces it. "busy" waits for
 * that next one, so always follow it with how it went. */
export function toast(text: string, tone: Tone = "success") {
    clearTimeout(timer);
    toasts.current = { text, tone };
    if (tone !== "busy")
        timer = setTimeout(() => (toasts.current = null), 2000);
}
