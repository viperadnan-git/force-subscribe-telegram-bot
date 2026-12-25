import { popup } from "../telegram";

/** For every dialog: set `native` to false to always draw the kit's Dialog. */
export const dialogs = { native: true };

/** For one dialog, over `dialogs`. */
export type DialogOptions = { native?: boolean };

type Request = {
    title: string;
    body: string[];
    confirmLabel?: string;
    destructive: boolean;
    cancellable: boolean;
    settle: (ok: boolean) => void;
};

export const dialog = $state<{ current: Request | null }>({ current: null });

function open(
    req: Omit<Request, "settle">,
    options?: DialogOptions,
): Promise<boolean> {
    const shown =
        (options?.native ?? dialogs.native) &&
        popup({
            title: req.title,
            message: req.body.join("\n\n"),
            buttons: req.cancellable
                ? [
                      req.confirmLabel
                          ? {
                                id: "ok",
                                type: req.destructive
                                    ? "destructive"
                                    : "default",
                                text: req.confirmLabel,
                            }
                          : { id: "ok", type: "ok" },
                      { type: "cancel" },
                  ]
                : [{ type: "close" }],
        });
    if (shown) return shown.then((id) => id === "ok");
    return draw(req);
}

function draw(req: Omit<Request, "settle">): Promise<boolean> {
    // A second request would strand the first caller's promise.
    dialog.current?.settle(false);

    return new Promise((resolve) => {
        dialog.current = {
            ...req,
            settle: (ok) => {
                dialog.current = null;
                resolve(ok);
            },
        };
    });
}

export const ask = (
    title: string,
    body: string | string[],
    confirmLabel?: string,
    destructive = true,
    options?: DialogOptions,
): Promise<boolean> =>
    open(
        {
            title,
            body: Array.isArray(body) ? body : [body],
            confirmLabel,
            destructive,
            cancellable: true,
        },
        options,
    );

export const alert = (
    title: string,
    body: string | string[],
    options?: DialogOptions,
): Promise<void> =>
    open(
        {
            title,
            body: Array.isArray(body) ? body : [body],
            destructive: false,
            cancellable: false,
        },
        options,
    ).then(() => {});
