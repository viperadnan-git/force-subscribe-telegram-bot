// The platform has neither btoa nor Buffer.
const CHARS =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function base64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const [a, b, c] = [bytes[i], bytes[i + 1], bytes[i + 2]];
        out += CHARS[a >> 2] + CHARS[((a & 3) << 4) | ((b ?? 0) >> 4)];
        out += b === undefined ? "=" : CHARS[((b & 15) << 2) | ((c ?? 0) >> 6)];
        out += c === undefined ? "=" : CHARS[c & 63];
    }
    return out;
}
