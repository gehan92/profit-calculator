/**
 * The shop logo (Pro, spec D10): a PNG or JPG of at most 500 KB, kept in the
 * private Storage bucket "logos" at `<shop id>/logo`. The file is checked by what
 * it really contains, not only by the name or type the browser claims.
 */
export const LOGO_BUCKET = "logos";
export const LOGO_MAX_BYTES = 524_288;

export type LogoType = "image/png" | "image/jpeg";

export type LogoCheck = { ok: true; type: LogoType } | { ok: false; error: "empty" | "tooBig" | "notPicture" };

/** Where a shop's logo is kept. */
export function logoPathOf(businessId: string): string {
  return `${businessId}/logo`;
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];

const startsWith = (bytes: Uint8Array, signature: readonly number[]) => signature.every((byte, index) => bytes[index] === byte);

/** Whether these bytes are a PNG or a JPG of an allowed size. */
export function checkLogoFile(bytes: Uint8Array): LogoCheck {
  if (bytes.length === 0) return { ok: false, error: "empty" };
  if (bytes.length > LOGO_MAX_BYTES) return { ok: false, error: "tooBig" };
  if (startsWith(bytes, PNG)) return { ok: true, type: "image/png" };
  if (startsWith(bytes, JPEG)) return { ok: true, type: "image/jpeg" };
  return { ok: false, error: "notPicture" };
}

/** A picture ready for `<img src>`: "data:image/png;base64,…". */
export function logoDataUrl(bytes: Uint8Array, type: LogoType): string {
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
}
