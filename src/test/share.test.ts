import { describe, expect, it } from "vitest";

import { isShareableHost } from "@/lib/share";

describe("QR code link", () => {
  it("treats preview addresses as not shareable", () => {
    expect(isShareableHost("id-preview--91d13a6d-4ecc-40c3-8c13-03f050c29939.lovable.app")).toBe(
      false,
    );
    expect(isShareableHost("preview-3--meu-jogo.lovable.app")).toBe(false);
    expect(isShareableHost("localhost")).toBe(false);
  });

  it("treats published addresses and own domains as shareable", () => {
    expect(isShareableHost("sicredi-arrancadao2027.lovable.app")).toBe(true);
    expect(isShareableHost("arrancadao.com.br")).toBe(true);
  });
});
