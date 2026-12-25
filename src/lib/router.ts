// parse() and href() must round-trip every Loc, so a reload or a link from the
// bot opens the right screen.
export type Loc =
    | { name: "home" | "pick" | "bot" | "help" }
    | { name: "chat" | "people" | "require" | "join"; id: number };

export function parse(path: string): Loc {
    const [name, rawId, page] = path.split("/").filter(Boolean);
    const id = Number(rawId);
    if (Number.isSafeInteger(id) && id < 0) {
        if (name === "join") return { name, id };
        if (name === "chat")
            return page === "people" || page === "require"
                ? { name: page, id }
                : { name, id };
    }
    return name === "pick" || name === "bot" || name === "help"
        ? { name }
        : { name: "home" };
}

export function href(loc: Loc) {
    if (loc.name === "home") return "/";
    if (!("id" in loc)) return `/${loc.name}`;
    if (loc.name === "join" || loc.name === "chat")
        return `/${loc.name}/${loc.id}`;
    return `/chat/${loc.id}/${loc.name}`;
}

/** The screens a link has under it, to go back to. */
export function stackFor(loc: Loc): Loc[] {
    if (loc.name === "home" || loc.name === "join") return [loc];
    if (loc.name === "people" || loc.name === "require")
        return [{ name: "home" }, { name: "chat", id: loc.id }, loc];
    return [{ name: "home" }, loc];
}
