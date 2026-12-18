/**
 * Salted SHA-256 hashing for the 4-digit Admin PIN using Web Crypto API.
 * Stored format: "<saltHex>:<hashHex>"
 */
export async function hashPin(pin: string, existingSalt?: string): Promise<string> {
  const cleanPin = pin.trim();
  const saltBytes = existingSalt
    ? hexToBytes(existingSalt)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);

  const encoder = new TextEncoder();
  const data = encoder.encode(`${saltHex}:${cleanPin}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hashHex = bytesToHex(new Uint8Array(digest));

  return `${saltHex}:${hashHex}`;
}

export async function verifyPin(
  pin: string,
  storedHash: string | null | undefined
): Promise<boolean> {
  if (!storedHash) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [saltHex] = parts;
  const candidate = await hashPin(pin, saltHex);
  return timingSafeEqual(candidate, storedHash);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return arr;
}
