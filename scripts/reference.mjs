// The reference of Scratch for Java from its catalog, as small as an editor needs it: api.json.
const plain = text => text?.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&").replace(/\{@\w+ ([^}]*)\}/g, "$1").replaceAll("`", "") || undefined;

/** [{ class, name, static, type, params: [{ name, type }], about, de, block, url }]; a constructor has the type null. */
export const reference = catalog => catalog.methods.filter(m => m.availability !== "desktop-only" && !m.owner.includes(".internal.")).map(m => ({
  class: m.className, name: m.methodName === "constructor" ? m.className : m.methodName, static: m.static || undefined, type: m.methodName === "constructor" ? null : m.returnType,
  params: m.params.map(p => ({ name: p.slice(p.lastIndexOf(" ") + 1), type: p.slice(0, p.lastIndexOf(" ")) })),
  about: plain(m.summary), de: plain(m.translations?.de?.description), block: plain(m.scratchblock), url: m.docsUrl,
}));
