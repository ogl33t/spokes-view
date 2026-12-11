import type { Nodes, Parents, PhrasingContent, Root, RootContent } from "mdast";

/** The labels Spokes notes start a line with. */
const LABEL = /^(Spec|Decision|Acceptance|Evidence):/;

/**
 * Reads Markdown the way notes are written, as plain text that may use Markdown:
 * raw HTML is text, an image is a link to it (opening a note fetches nothing), a line break
 * stays a line break, and a Spokes label that starts a line is bold.
 */
export function remarkNotes() {
  return (tree: Root): void => {
    rewrite(tree, false);
  };
}

function rewrite(parent: Parents, inLink: boolean): void {
  const holdsText = parent.type === "paragraph";
  const children: RootContent[] = [];
  for (const child of parent.children) {
    const next = plain(child, parent, inLink);
    if ("children" in next) rewrite(next, inLink || isLink(next));
    children.push(next);
  }
  // Each kind of parent keeps its own kind of children; only text, breaks and links change.
  Object.assign(parent, {
    children: holdsText ? lines(children as PhrasingContent[]) : withBreaks(children),
  });
}

const isLink = (node: Nodes): boolean => node.type === "link" || node.type === "linkReference";

/** Raw HTML as the text it is, and an image as a link (or just its words, inside a link). */
function plain(node: RootContent, parent: Parents, inLink: boolean): RootContent {
  if (node.type === "html") {
    const text = { type: "text" as const, value: node.value };
    const inline = parent.type !== "root" && parent.type !== "blockquote" && !isBlockHolder(parent);
    return inline ? text : { type: "paragraph", children: [text] };
  }
  if (node.type === "image") {
    const text = { type: "text" as const, value: node.alt || node.url };
    return inLink ? text : { type: "link", url: node.url, title: node.title, children: [text] };
  }
  if (node.type === "imageReference") {
    const text = { type: "text" as const, value: node.alt || node.label || node.identifier };
    if (inLink) return text;
    const { identifier, label, referenceType } = node;
    return { type: "linkReference", identifier, label, referenceType, children: [text] };
  }
  return node;
}

const isBlockHolder = (node: Parents): boolean =>
  node.type === "listItem" || node.type === "footnoteDefinition";

/** Turns the newlines inside text into line breaks. */
function withBreaks<T extends RootContent>(children: T[]): (T | PhrasingContent)[] {
  return children.flatMap((child): (T | PhrasingContent)[] => {
    if (child.type !== "text") return [child];
    return child.value
      .split(/\r\n?|\n/)
      .flatMap((value, i): PhrasingContent[] => [
        ...(i > 0 ? [{ type: "break" as const }] : []),
        ...(value ? [{ type: "text" as const, value }] : []),
      ]);
  });
}

/** A paragraph's content with its line breaks kept and the labels that start a line bold. */
function lines(children: PhrasingContent[]): PhrasingContent[] {
  const broken: PhrasingContent[] = withBreaks(children);
  return broken.flatMap((child, i) => {
    const startsLine = i === 0 || broken[i - 1]?.type === "break";
    const label = startsLine && child.type === "text" ? LABEL.exec(child.value)?.[0] : undefined;
    if (!label || child.type !== "text") return [child];
    const rest = child.value.slice(label.length);
    const bold: PhrasingContent = { type: "strong", children: [{ type: "text", value: label }] };
    return rest ? [bold, { type: "text", value: rest }] : [bold];
  });
}
