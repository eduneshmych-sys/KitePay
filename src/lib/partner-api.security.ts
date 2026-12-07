const encoder = new TextEncoder();

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export type PartnerCanonicalRequest = {
  method: string;
  pathname: string;
  timestamp: string;
  nonce: string;
  body: string;
};

export function canonicalizePartnerRequest(request: PartnerCanonicalRequest): string {
  return [
    request.method.toUpperCase(),
    request.pathname,
    request.timestamp,
    request.nonce,
    request.body,
  ].join("\n");
}

export function isFreshPartnerTimestamp(timestamp: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!/^\d{10}$/.test(timestamp)) return false;
  const parsed = Number(timestamp);
  return Number.isSafeInteger(parsed) && Math.abs(nowSeconds - parsed) <= 300;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(value: string): Uint8Array | null {
  if (!/^(?:[a-f0-9]{2})+$/i.test(value)) return null;
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = value.slice(index * 2, index * 2 + 2);
    const parsed = Number.parseInt(byte, 16);
    if (!Number.isFinite(parsed)) return null;
    bytes[index] = parsed;
  }
  return bytes;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", toArrayBuffer(encoder.encode(value)));
  return bytesToHex(new Uint8Array(digest));
}

export async function signPartnerRequest(secret: string, canonicalRequest: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(encoder.encode(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, toArrayBuffer(encoder.encode(canonicalRequest)));
  return bytesToHex(new Uint8Array(signature));
}

export async function verifyPartnerRequestSignature(
  secret: string,
  canonicalRequest: string,
  signatureHex: string,
): Promise<boolean> {
  const signature = hexToBytes(signatureHex);
  if (!signature || signature.byteLength !== 32) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      toArrayBuffer(encoder.encode(secret)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    return await crypto.subtle.verify("HMAC", key, toArrayBuffer(signature), toArrayBuffer(encoder.encode(canonicalRequest)));
  } catch {
    return false;
  }
}

export function createPartnerCredential(environment: "test" | "live" = "test"): string {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  return `kp_${environment}_${bytesToHex(randomBytes)}`;
}

export function createOneTimeLinkCode(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
}