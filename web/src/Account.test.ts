import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SignedIn } from "./Account";

describe("SignedIn", () => {
  it("names the signed-in account and signs out with a form post", () => {
    const html = renderToStaticMarkup(createElement(SignedIn, { email: "owner@example.com" }));
    expect(html).toContain("owner@example.com");
    expect(html).toContain('<form action="/auth/logout" method="post">');
    expect(html).toContain('type="submit"');
    expect(html).toContain("Sign out");
  });

  it("shows nothing when sign-in is off", () => {
    expect(renderToStaticMarkup(createElement(SignedIn, { email: null }))).toBe("");
  });
});
