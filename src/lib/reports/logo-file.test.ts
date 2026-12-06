import { describe, expect, it } from "vitest";
import { checkLogoFile, LOGO_MAX_BYTES, logoDataUrl, logoPathOf } from "./logo-file";

const png = (extra = 10) => Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(extra).fill(0)]);
const jpeg = (extra = 10) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(extra).fill(0)]);

describe("checking a logo file", () => {
  it("accepts a PNG and a JPG by what they contain", () => {
    expect(checkLogoFile(png())).toEqual({ ok: true, type: "image/png" });
    expect(checkLogoFile(jpeg())).toEqual({ ok: true, type: "image/jpeg" });
  });

  it("refuses a file that is not a picture, whatever it is called", () => {
    expect(checkLogoFile(new TextEncoder().encode("<svg onload=alert(1)></svg>"))).toEqual({ ok: false, error: "notPicture" });
    expect(checkLogoFile(new TextEncoder().encode("GIF89a......"))).toEqual({ ok: false, error: "notPicture" });
    expect(checkLogoFile(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toEqual({ ok: false, error: "notPicture" });
  });

  it("refuses an empty file and one over 500 KB", () => {
    expect(checkLogoFile(new Uint8Array())).toEqual({ ok: false, error: "empty" });
    expect(LOGO_MAX_BYTES).toBe(524_288);
    expect(checkLogoFile(png(LOGO_MAX_BYTES))).toEqual({ ok: false, error: "tooBig" });
    expect(checkLogoFile(png(LOGO_MAX_BYTES - 8))).toEqual({ ok: true, type: "image/png" });
  });
});

describe("where the logo is kept", () => {
  it("is <shop id>/logo", () => {
    expect(logoPathOf("4f0c1c3e-1111-2222-3333-444444444444")).toBe("4f0c1c3e-1111-2222-3333-444444444444/logo");
  });

  it("turns the bytes into a picture address", () => {
    expect(logoDataUrl(Uint8Array.from([1, 2, 3]), "image/png")).toBe("data:image/png;base64,AQID");
  });
});
