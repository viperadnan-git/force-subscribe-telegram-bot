import { href, type Loc, parse, stackFor } from "./router";

// Every open screen, bottom first. Each history entry carries the whole stack,
// so going back or reloading knows them all. The hash holds the launch data.
const url = (loc: Loc) => href(loc) + location.search + location.hash;
const write = (how: "pushState" | "replaceState", stack: Loc[]) =>
    history[how]({ stack }, "", url(stack[stack.length - 1]));

const saved = (state: unknown) => (state as { stack?: Loc[] } | null)?.stack;

export const nav = $state<{ stack: Loc[] }>({ stack: [{ name: "home" }] });

export function open() {
    history.scrollRestoration = "manual";
    const held = saved(history.state);
    nav.stack = held ?? stackFor(parse(location.pathname));
    if (!held)
        nav.stack.forEach((_, i) => {
            write(
                i ? "pushState" : "replaceState",
                $state.snapshot(nav.stack).slice(0, i + 1),
            );
        });
    addEventListener("popstate", (event) => {
        nav.stack = saved(event.state) ?? stackFor(parse(location.pathname));
    });
}

export function go(loc: Loc) {
    nav.stack = [...nav.stack, loc];
    write("pushState", $state.snapshot(nav.stack));
}

/** In place of the screen on top. */
export function land(loc: Loc) {
    nav.stack = [...nav.stack.slice(0, -1), loc];
    write("replaceState", $state.snapshot(nav.stack));
}

export const back = () => history.back();
