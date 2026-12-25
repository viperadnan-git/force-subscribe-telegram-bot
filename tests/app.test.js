import { expect, test } from "bun:test";
import { href, parse, stackFor } from "../src/lib/router.ts";
import { zip } from "../src/lib/zip.ts";

test("every screen survives a reload", () => {
    for (const loc of [
        { name: "home" },
        { name: "pick" },
        { name: "bot" },
        { name: "help" },
        ...["chat", "people", "require", "join"].map((name) => ({
            name,
            id: -1001234567890,
        })),
    ])
        expect(parse(href(loc))).toEqual(loc);
    for (const path of ["/chat/x", "/chat/5", "/nope", "/join"])
        expect(parse(path)).toEqual({ name: "home" });
});

test("a link from the bot has its way back under it", () => {
    expect(stackFor({ name: "people", id: -1 }).map(href)).toEqual([
        "/",
        "/chat/-1",
        "/chat/-1/people",
    ]);
});

test("a zip is shut past its pull, and open to the gap well before it", () => {
    const heights = (path) =>
        path
            .slice(1, -1)
            .split("L")
            .map((point) => Number(point.split(" ")[1]));
    const shut = heights(zip(390, 100, 0, 30).gap);
    expect(new Set(shut)).toEqual(new Set([50]));
    const open = heights(zip(390, 100, 390 + 210, 30).gap);
    expect(new Set(open)).toEqual(new Set([20, 80]));
    expect(zip(0, 100, 0, 30).gap).not.toContain("NaN");
});
