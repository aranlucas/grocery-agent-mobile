export type PositionedNode = { position?: { start: { offset?: number } } };

// An unclosed link or image makes the parser rewrite text from that point on, so node offsets
// after it no longer match the source.
const openLink = /\[[^\]]*$|\]\([^)]*$/u;

/**
 * Parses a message that grows at its end without parsing the finished part again. Blocks before
 * the last two are kept: text still to come can extend the last block, and can join it to the one
 * before ("1. Milk", blank line, "2" is a paragraph until its "." arrives).
 *
 * A link definition only reaches blocks that are not finished yet, so parse the whole message once
 * it is complete.
 */
export function createStreamingMarkdown<T extends PositionedNode>(
  parse: (markdown: string) => readonly T[],
) {
  let finishedText = "";
  let finished: T[] = [];

  return (content: string): T[] => {
    if (!content.startsWith(finishedText)) {
      finishedText = "";
      finished = [];
    }
    const open = content.slice(finishedText.length);
    const nodes = parse(open);
    const start = nodes.at(-2)?.position?.start.offset;
    if (nodes.length < 3 || start === undefined || openLink.test(open)) {
      return [...finished, ...nodes];
    }

    // Cut at the start of the line: indentation belongs to the block that follows it.
    const cut = open.lastIndexOf("\n", start - 1) + 1;
    const blocks = [...finished, ...nodes];
    finishedText += open.slice(0, cut);
    finished = blocks.slice(0, -2);
    return blocks;
  };
}
