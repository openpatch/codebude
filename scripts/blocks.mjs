// Scratch's blocks with the Java that does the same, from Scratch for Java's catalog: blocks.json, which the IDE's palette shows.
const order = ["motion", "looks", "sound", "events", "control", "sensing", "operators", "pen", "clock"];
/** By the block's text; the first match counts. */
const rules = [
  ["events", /^when |broadcast/], ["sensing", /touching|distance to|mouse|key |answer|ask |timer|drag mode/], ["sound", /sound|volume/],
  ["looks", /say|think|costume|backdrop|size|effect|layer|show|hide|stamp/], ["control", /clone|wait|stop/],
  ["motion", /move|turn|go to|glide|position|direction|change [xy]|set [xy]|bounce|point|rotation/],
];
const byClass = { Clock: "clock", Operators: "operators", Random: "operators", Pen: "pen" };
const values = {
  double: name => /second/.test(name) ? "1" : /^(x|y)$/.test(name) ? "0" : /percent|size|volume/i.test(name) ? "100" : name === "min" ? "1" : "10",
  int: name => /^(min|from)$/.test(name) ? "1" : "10",
  String: name => name === "text" ? '"Hello!"' : name === "question" ? '"What is your name?"' : `"${name}"`,
  boolean: () => "true", KeyCode: () => "KeyCode.SPACE", Color: () => "new Color(255, 0, 0)", RotationStyle: () => "RotationStyle.LEFT_RIGHT",
  Sprite: () => "other", Vector2: () => "new Vector2(0, 0)", Layer: () => "Layer.FRONT",
};
const plain = text => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");

export function blocks(catalog) {
  const out = [
    { category: "control", block: "repeat (10)", code: "for (int i = 0; i < 10; i++) {\n  \n}" },
    { category: "control", block: "repeat until <>", code: "while (true) {\n  \n}" },
    { category: "control", block: "if <> then", code: "if (true) {\n  \n}" },
    { category: "control", block: "if <> then else", code: "if (true) {\n  \n} else {\n  \n}" },
  ];
  for (const m of catalog.methods) {
    if (!m.scratchblock || !["Sprite", "Stage", ...Object.keys(byClass)].includes(m.className)) continue;
    const block = plain(m.scratchblock), params = m.params.map(p => [p.slice(0, p.lastIndexOf(" ")), p.slice(p.lastIndexOf(" ") + 1)]);
    const isEvent = m.returnType === "void" && /^when/.test(m.methodName);
    const args = params.map(([type, name]) => type.startsWith("Class<") ? "Sprite.class" : values[type]?.(name) ?? name).join(", ");
    const on = m.static ? m.className : m.className === "Pen" ? "this.getPen()" : "this";
    const code = isEvent ? `@Override\npublic void ${m.methodName}(${m.params.join(", ")}) {\n  \n}` : `${on}.${m.methodName}(${args})${m.returnType === "void" ? ";" : ""}`;
    const category = byClass[m.className] ?? rules.find(([, pattern]) => pattern.test(block))?.[0] ?? "looks", twin = out.find(b => b.block === block && b.code === code);
    if (twin) twin.in = undefined; // sprites and stages have it
    // of several versions of a method, the one with the simplest values
    else if (!out.some(b => b.block === block && b.in === m.className)) out.push({ category, block, code, in: ["Sprite", "Stage"].includes(m.className) ? m.className : undefined, about: m.summary, de: m.translations?.de?.description });
  }
  const shape = b => b.block.startsWith("when ") ? 0 : b.block.startsWith("<") ? 2 : b.block.startsWith("(") ? 3 : 1;
  return out.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || shape(a) - shape(b));
}
