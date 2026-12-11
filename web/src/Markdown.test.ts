/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown";

const render = (text: string) => renderToStaticMarkup(createElement(Markdown, { text }));

describe("Markdown notes", () => {
  it("formats headings, lists, code and tables", () => {
    const html = render(
      [
        "## Plan",
        "",
        "- one",
        "- two",
        "",
        "```sh",
        "npm test",
        "```",
        "",
        "Run `x`.",
        "",
        "| a | b |",
        "| - | - |",
        "| 1 | 2 |",
      ].join("\n"),
    );
    expect(html).toContain("<h2>Plan</h2>");
    expect(html).toMatch(/<ul>\s*<li>one<\/li>\s*<li>two<\/li>\s*<\/ul>/);
    expect(html).toContain('<pre><code class="language-sh">npm test\n</code></pre>');
    expect(html).toContain("<code>x</code>");
    expect(html).toContain('<div class="md-table"><table>');
    expect(html).toContain("<td>1</td>");
  });

  it("shows task lists as checkboxes nobody can tick", () => {
    const html = render("- [x] done\n- [ ] to do");
    expect(html.match(/<input type="checkbox" disabled=""/g)).toHaveLength(2);
    expect(html).toContain('checked=""');
  });

  it("opens links in a new tab, bare URLs too", () => {
    for (const text of ["[spec](https://example.com/s)", "see https://example.com/s"]) {
      expect(render(text)).toContain(
        '<a href="https://example.com/s" target="_blank" rel="noopener noreferrer">',
      );
    }
  });

  it("makes no link of a script URL", () => {
    const html = render("[go](javascript:alert(1))");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<a");
    expect(html).toContain("go");
  });

  it("follows no link within the note, so the page's URL stays", () => {
    const html = render("see[^1] and [here](#there)\n\n[^1]: the detail");
    expect(html).not.toContain("<a");
    expect(html).not.toContain("↩");
    expect(html).toContain("here");
    expect(html).toContain("the detail");
  });

  it("shows raw HTML as text, so nothing in it runs", () => {
    const html = render(
      '<script>alert(1)</script>\n\nhi <img src=x onerror="alert(2)"> there\n\nuse <id> here',
    );
    expect(html).not.toMatch(/<(script|img)/);
    expect(html).toContain("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(2)&quot;&gt;");
    expect(html).toContain("use &lt;id&gt; here");
  });

  it("links to an image rather than fetching it", () => {
    const html = render(
      "![shot](https://example.com/a.png)\n\n![r][ref]\n\n[ref]: https://e.com/b",
    );
    expect(html).not.toContain("<img");
    expect(html).toContain('<a href="https://example.com/a.png"');
    expect(html).toContain(">shot</a>");
    expect(html).toContain('<a href="https://e.com/b"');
    const nested = render("[![badge](https://e.com/a.png)](https://e.com/page)");
    expect(nested.match(/<a /g)).toHaveLength(1);
    expect(nested).toContain(">badge</a>");
  });

  it("keeps the line breaks the writer typed", () => {
    expect(render("first\nsecond")).toBe("<p>first<br/>\nsecond</p>");
    expect(render("- item\n  more")).toContain("item<br/>\nmore");
    expect(render("x\rSpec: y")).toContain("x<br/>\n<strong>Spec:</strong> y");
  });

  it("bolds the Spec, Decision, Acceptance and Evidence labels that start a line", () => {
    const html = render(
      "Spec:\nDecision: a, because b\n- Acceptance: it works\n\nEvidence: `ran` it\npr: x",
    );
    for (const label of ["Spec:", "Decision:", "Acceptance:", "Evidence:"]) {
      expect(html).toContain(`<strong>${label}</strong>`);
    }
    expect(html).toContain("<strong>Decision:</strong> a, because b");
    expect(html).not.toContain("<strong>pr:");
  });

  it("leaves a label alone in the middle of a line or in code", () => {
    const html = render("the Decision: stands\n**x** Spec: no\n\n```\nSpec: code\n```");
    expect(html).not.toContain("<strong>Decision:");
    expect(html).not.toContain("<strong>Spec:");
  });

  it("strikes through only with a double tilde, so ~/paths stay as typed", () => {
    expect(render("~a~ and ~~b~~")).toBe("<p>~a~ and <del>b</del></p>");
  });

  it("scrolls long code and wide tables inside their own box", () => {
    const css = readFileSync(new URL("./panel.css", import.meta.url), "utf8");
    for (const selector of ["\\.markdown pre", "\\.md-table"]) {
      const rule = new RegExp(`\\n${selector} \\{([^}]*)\\}`).exec(css)?.[1];
      expect(rule).toContain("overflow-x: auto");
    }
  });
});
