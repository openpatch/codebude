// The editors for pictures, sounds and maps, which are only loaded when somebody needs them.

/** Files that have an editor of their own on a full page. Other pictures and sounds can be copied as PNG and WAV. */
export const hasTool = path => /\.(png|svg|wav|tmx|gpl|frag|glsl)$/i.test(path);
let tools = null;
/** Loads the editors for pictures, sounds and maps. */
export const loadTools = () => tools ??= import("./editors.js").catch(e => {
  tools = null; // the next file tries again
  throw e;
});
