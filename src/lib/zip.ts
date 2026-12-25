/** How far behind the pull the zip reaches its full gap. */
export const OPENING = 210;
const PITCH = 26;

/** A zip across `width`, closed from `at` on. Before it, it opens to `gap`
 * above and below its middle. */
export function zip(width: number, height: number, at: number, gap: number) {
    const middle = height / 2;
    const open = (x: number) =>
        x >= at
            ? 0
            : gap * Math.sin((Math.min(1, (at - x) / OPENING) * Math.PI) / 2);
    const point = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;

    const xs: number[] = [];
    for (let x = 0; x < width; x += 6) xs.push(x);
    xs.push(width);
    const edge = (side: 1 | -1) =>
        xs.map((x) => point(x, middle + side * open(x)));
    const top = edge(-1);

    let teeth = "";
    const tooth = (x: number, side: 1 | -1) => {
        const turn = Math.atan((side * (open(x + 1) - open(x - 1))) / 2);
        const y = middle + side * Math.max(6, open(x));
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const corners = [
            [-3, -8],
            [3, -8],
            [3, 8],
            [-3, 8],
        ].map(([u, v]) => point(x + u * cos - v * sin, y + u * sin + v * cos));
        teeth += `M${corners.join("L")}Z`;
    };
    for (let x = 6; x < width + PITCH / 2; x += PITCH) {
        tooth(x, -1);
        tooth(x + PITCH / 2, 1);
    }

    return {
        field: `M0 0L${top.join("L")}L${width} 0Z`,
        gap: `M${top.join("L")}L${edge(1).reverse().join("L")}Z`,
        teeth,
    };
}
