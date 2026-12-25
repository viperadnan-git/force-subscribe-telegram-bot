/** `fn` over every item, `width` at a time, so the Bot API never sees the
 * whole burst. One item's failure is logged, and the rest go on. */
export async function pooled(items, fn, width = 5) {
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const item = items[next++];
            try {
                await fn(item);
            } catch (error) {
                console.warn(`pooled: ${error?.message}`);
            }
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(width, items.length) }, worker),
    );
}
