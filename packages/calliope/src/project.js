// What a Calliope file holds: the blocks, written exactly as MakeCode writes them into its main.blocks. So programs can go there and come back.

/** The libraries of every program. The firmware in dist/firmware belongs to exactly these: see scripts/downloads.mjs. */
export const LIBRARIES = ["core", "radio", "microphone", "servo"];
export const EMPTY = `<xml xmlns="https://developers.google.com/blockly/xml">
  <block type="pxt-on-start" id="start" x="0" y="0"></block>
  <block type="device_forever" id="forever" x="240" y="0"></block>
</xml>
`;

/** The blocks in a file; an empty one has the two that every program begins with. Throws when these are no blocks. */
export function readBlocks(text) {
  if (!text.trim()) return EMPTY;
  const xml = new DOMParser().parseFromString(text, "text/xml");
  if (xml.documentElement.localName !== "xml" || xml.querySelector("parsererror")) throw new Error("no blocks");
  return text;
}
/** All blocks of a file in the order in which problems count them. */
export const listOf = text => [...new DOMParser().parseFromString(text, "text/xml").querySelectorAll("block")].map(b => b.getAttribute("id"));

/** The files of a MakeCode project with these blocks and the TypeScript they mean. */
export const makecodeFiles = (name, xml, ts) => ({
  "main.blocks": xml, "main.ts": ts, "README.md": " ",
  "pxt.json": JSON.stringify({ name, description: "", dependencies: Object.fromEntries(LIBRARIES.map(l => [l, "*"])), files: ["main.blocks", "main.ts", "README.md"], preferredEditor: "blocksprj" }, null, 4),
});
/** A name for a file on the Calliope's drive. */
export const fileName = name => `mini-${name.normalize("NFKD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "program"}.hex`;
