import { expect, it } from "vitest";
import { isEmptyMessage } from "../../src/messageBody.js";

it.each([
  [{ type: "text" }, true],
  [{ type: "text", content: "  \n" }, true],
  [{ type: "text", content: "Hello" }, false],
  [{ type: "embed" }, true],
  [{ type: "embed", content: "left over from the text tab", embed: {} }, true],
  [{ type: "embed", embed: { color: 0xa3a6ff, title: " " } }, true],
  [{ type: "embed", embed: { color: 0xa3a6ff, fields: [] } }, true],
  [{ type: "embed", embed: { image: "https://cdn.test/a.png" } }, false],
  [{ type: "embed", embed: { fields: [{ name: "a", value: "b" }] } }, false],
] as const)("%j is empty: %s", (message, empty) => {
  expect(isEmptyMessage(message)).toBe(empty);
});
