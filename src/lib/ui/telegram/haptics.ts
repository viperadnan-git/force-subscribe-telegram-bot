import { safely, webApp } from "./index";

/**
 * Telegram's three haptic vocabularies are not interchangeable. These follow
 * BotFather's own app, so call sites cannot drift:
 *
 *   notify    the outcome of something the user asked for: a save, a copy
 *   selection a tick or a pick from a list
 *   impact    a control that moves under the finger: light for a switch or
 *             a small button, soft for a segment or a section opening
 *
 * A tap that only goes somewhere, or starts something whose outcome will
 * speak for itself, has none.
 */

type Outcome = "success" | "warning" | "error";

const feedback = () => webApp?.HapticFeedback;

export const notify = (outcome: Outcome = "success") =>
    safely(() => feedback()?.notificationOccurred(outcome));

export const selection = () => safely(() => feedback()?.selectionChanged());

export const impact = (
    style: "light" | "medium" | "heavy" | "rigid" | "soft" = "light",
) => safely(() => feedback()?.impactOccurred(style));

export async function run<T>(
    op: () => Promise<T>,
    outcome: (result: T) => Outcome = () => "success",
): Promise<T> {
    try {
        const result = await op();
        notify(outcome(result));
        return result;
    } catch (error) {
        notify("error");
        throw error;
    }
}
