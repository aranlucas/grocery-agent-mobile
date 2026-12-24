import { expect, test } from "vitest";
import { createStreamingMarkdown, type PositionedNode } from "../src/lib/streaming-markdown";
// The package entry loads React Native, so import the parser on its own.
// @ts-expect-error This file has no type declarations.
import { parseMarkdown } from "../node_modules/react-native-markdown-stream/lib/module/core/parser.js";

type Node = PositionedNode & { children?: Node[] };
const parse = (text: string) => (parseMarkdown(text) as unknown as { children: Node[] }).children;
// Offsets are relative to the text that was parsed, and nothing draws them.
const drawn = (nodes: readonly Node[]) =>
  JSON.parse(JSON.stringify(nodes, (key, value) => (key === "position" ? undefined : value)));

const reply = `# Dinner plan

Roast the **chicken** at 425°F with _lemon_.

1. Milk

2. Eggs

   Free range if they have them.

3. Oats

- Onions
- [Carrots](https://example.com/a)

  - Peeled

| Item | Price |
| --- | --- |
| Rice | 2.99 |

> Use up the spinach first.

\`\`\`
not a list:

- one
\`\`\`

Serves *four*.
Second line.

---

![Soup](https://example.com/soup.png) and ~~cream~~

All done.`;

test("a reply shows the same blocks at every step as parsing all of it", () => {
  const stream = createStreamingMarkdown(parse);
  for (let end = 1; end <= reply.length; end++) {
    const text = reply.slice(0, end);
    expect(drawn(stream(text)), JSON.stringify(text.slice(-40))).toEqual(drawn(parse(text)));
  }
});

test("finished blocks are neither parsed again nor replaced", () => {
  let parsed = 0;
  const stream = createStreamingMarkdown((text) => {
    parsed = text.length;
    return parse(text);
  });
  const long = "A paragraph about dinner.\n\n".repeat(200);
  const before = stream(long);
  const after = stream(`${long}More`);
  expect(parsed).toBeLessThan(100);
  expect(after[0]).toBe(before[0]);
});

test("text that is not a continuation starts over", () => {
  const stream = createStreamingMarkdown(parse);
  stream("One\n\nTwo\n\nThree\n\nFour");
  expect(drawn(stream("Other"))).toEqual(drawn(parse("Other")));
});
