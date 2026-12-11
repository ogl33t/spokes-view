import type { ReactElement } from "react";
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkNotes } from "./remarkNotes";

/** A single tilde is a home directory in notes far more often than strikethrough. */
const PLUGINS: Options["remarkPlugins"] = [[remarkGfm, { singleTilde: false }], remarkNotes];

const COMPONENTS: Components = {
  // A link whose address was refused (a script URL) is just its words. So is a link within
  // the note (a footnote's number): following it would change the page's URL, and the panel
  // and reader hold the same note. A footnote's "back" arrow is nothing without its link.
  a: ({ href, title, children }) =>
    href?.startsWith("#user-content-fnref") ? null : href && !href.startsWith("#") ? (
      <a href={href} title={title} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  // A wide table scrolls in its own box instead of widening the panel.
  table: ({ children }) => (
    <div className="md-table">
      <table>{children}</table>
    </div>
  ),
};

/** Notes as formatted Markdown. Raw HTML is shown as text, never rendered. */
export function Markdown({ text }: { text: string }): ReactElement {
  return (
    <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>
      {text}
    </ReactMarkdown>
  );
}
