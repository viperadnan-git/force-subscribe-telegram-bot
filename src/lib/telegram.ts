import { safely, webApp } from "$ui/telegram";

export * from "$ui/telegram";

let asked = false;

/** So the bot can say when something breaks. Once per launch: the launch data
 * never changes. */
export function askToMessage() {
    if (asked || webApp?.initDataUnsafe?.user?.allows_write_to_pm) return;
    asked = true;
    safely(() => webApp?.requestWriteAccess?.());
}
