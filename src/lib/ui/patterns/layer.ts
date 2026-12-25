import { getContext, setContext, tick } from "svelte";
import { createAttachmentKey } from "svelte/attachments";
import { onClose, onOpen, openerOf, tap } from "./focus";

const TITLE = Symbol("title");

/** The id for the title of the layer this sits in. */
export const titleId = () => getContext<string | undefined>(TITLE);

globalThis.addEventListener?.(
    "click",
    ({ target }) =>
        tap(target instanceof Element ? target.closest("button, a") : null),
    true,
);

function focus(layer: HTMLElement) {
    const at = document.activeElement as HTMLElement | null;
    const opener = openerOf(at);
    // Safari would ring one that was tapped.
    const focusVisible = !!opener?.matches(":focus-visible");
    const move = (to: HTMLElement | null) =>
        to?.focus({ preventScroll: true, focusVisible });

    move(onOpen(layer, at));

    return async () => {
        // Until then what is under it is still inert.
        await tick();
        const { activeElement, body } = document;
        const layers =
            document.querySelectorAll<HTMLElement>("[data-ui-layer]");
        for (const to of onClose(activeElement, body, opener, [...layers])) {
            move(to);
            // A disabled opener does not take it.
            if (document.activeElement !== body) break;
        }
    };
}

/** Makes an element a page over the page. What is under it must be inert.
 * Named by its Hero. */
export function openLayer(id: string) {
    setContext(TITLE, `${id}-title`);
    return {
        role: "dialog",
        tabindex: -1,
        // Not aria-modal: what is under it is inert, and a Toast must be heard.
        "data-ui-layer": "",
        "aria-labelledby": `${id}-title`,
        [createAttachmentKey()]: focus,
    } as const;
}
