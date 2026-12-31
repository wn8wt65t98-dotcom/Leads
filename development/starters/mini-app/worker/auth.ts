/* Проверка initData по схеме Telegram (Validating data received via the Mini App). */
const enc = (s: string) => new TextEncoder().encode(s);
async function hmac(key: Uint8Array<ArrayBuffer>, data: string) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc(data)));
}
const hex = (b: Uint8Array) => Array.from(b, v => v.toString(16).padStart(2, "0")).join("");

export async function signature(fields: [string, string][], token: string) {
  const check = fields.map(([k, v]) => `${k}=${v}`).sort().join("\n");
  return hex(await hmac(await hmac(enc("WebAppData"), token), check));
}

/** id пользователя или null, если подпись неверна, данные старые или без пользователя. */
export async function verifyInitData(raw: string, token: string, now: number, maxAgeSeconds = 3600): Promise<number | null> {
  if (!token || !raw || raw.length > 4096) return null;
  const params = new URLSearchParams(raw), keys = [...params.keys()];
  if (new Set(keys).size !== keys.length) return null;
  const hash = params.get("hash") ?? "";
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  const expected = await signature([...params].filter(([k]) => k !== "hash"), token);
  let diff = 0;                                   // сравнение за постоянное время
  for (let i = 0; i < 64; i++) diff |= expected.charCodeAt(i) ^ hash.charCodeAt(i);
  if (diff !== 0) return null;
  const age = now / 1000 - Number(params.get("auth_date"));
  if (!(age >= -60 && age <= maxAgeSeconds)) return null;
  try {
    const id = JSON.parse(params.get("user") ?? "null")?.id;
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch { return null }
}
