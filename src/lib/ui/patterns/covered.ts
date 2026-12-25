import { getContext, setContext } from "svelte";
import { dialog } from "./confirm.svelte";

const KEY = Symbol("covered");

/** Whether the layer this sits in has another, or a Dialog, on top. */
export function getCovered(): () => boolean {
    const layer: (() => boolean) | undefined = getContext(KEY);
    return () => !!dialog.current || !!layer?.();
}

/** For what is inside the caller. Being covered passes down. */
export function setCovered(covered: () => boolean) {
    const outer = getCovered();
    setContext(KEY, () => covered() || outer());
}
