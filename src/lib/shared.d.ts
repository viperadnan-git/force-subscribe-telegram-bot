// Types for the bot's own JavaScript modules behind `$shared`.
declare module "$shared/about.js" {
    export const REPO: string;
    export const NAME: string;
    export const SHORT: string;
}

declare module "$shared/fsub.js" {
    export const FSUB: [args: string, what: string, or?: string][];
}

declare module "$shared/rights.js" {
    import type { Problem } from "./types";

    export const MAX_REQUIRED: number;
    export const PROBLEMS: Record<Problem, string>;
}

declare module "$shared/text.js" {
    export function plural(n: number, one: string, many?: string): string;
}
