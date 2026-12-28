// The blocks: MakeCode's own, with its Blockly, and a toolbox made from them. `scripts/calliope.mjs` makes one file of it all.
// The file exports `make`: everything here once more, so that German and English blocks do not share what this module and MakeCode's keep in variables.
import * as Blockly from "blockly";
import * as makecode from "makecode:blocks";
import { allBuiltinBlocks, getBuiltinCategory, getPauseUntil, isBuiltin } from "makecode:snippets";
import { lf, pxt, pxtc } from "makecode:lib";
import * as pickers from "makecode:pickers";

const { utils: { xml: Xml } } = Blockly;
/** Only MakeCode's editor made with React can edit these. In a program from there, they stay as they are. */
const HIDDEN = new Set(["soundExpression_createSoundEffect"]);

/** `target`: what the compiler has to know about the Calliope; `apis`: all that its libraries can do, in this language; `strings`: other words in this language. */
export async function start({ target, apis, strings, language }) {
  pxt.setAppTarget(target);
  if (language !== "en") {
    pxt.Util.setUserLanguage(language);
    pxt.Util.setLocalizedStrings(strings);
  }
  // MakeCode's servers are not asked for anything; the compiler of the blocks has its result formatted by a worker, and then does not use that
  pxt.webConfig = { cdnUrl: "data:,", commitCdnUrl: "data:,/", workerjs: "" };
  pxt.worker = { ...pxt.worker, getWorker: () => ({ opAsync: async () => ({}) }) };
  makecode.FieldSoundEffect.prototype.showEditor_ = () => { };
  pxt.blocks.requirePxtBlockly = () => makecode;
  pxt.blocks.requireBlockly = () => Blockly;
  // a block with an unknown picker would lose what was picked
  for (const { selector, editor, validator } of (await pickers.start(pxt)).fieldEditors) makecode.registerFieldEditor(selector, editor, validator);
  const info = pxtc.getBlocksInfo(apis);
  makecode.initializeAndInject(info);

  // ---- the toolbox

  const words = { more: language === "de" ? "Mehr" : "More", advanced: language === "de" ? "Fortgeschritten" : "Advanced" };
  const builtIn = ["loops", "logic", "variables", "Math", "functions", "arrays", "text"], ownColour = ns => pxt.toolbox.convertColor(pxt.toolbox.getNamespaceColor(ns) || "#666666");
  /** Every block with all that belongs into its gaps. */
  function xmlOf(block, isShadow = false) {
    let xml;
    if (block.blockXml) xml = Xml.textToDom(block.blockXml);
    else {
      const fn = makecode.blockSymbol(block.attributes.blockId);
      if (!fn) return null;
      xml = makecode.createToolboxBlock(info, fn, pxt.blocks.compileInfo(fn), isShadow);
      if (fn.attributes.blockSetVariable !== undefined && fn.retType && !isShadow) {
        const raw = fn.attributes.blockSetVariable, set = Xml.textToDom('<block type="variables_set"><field name="VAR" variabletype=""></field><value name="VALUE"></value></block>');
        set.querySelector("field").textContent = !raw || pxt.blocks.isReservedWord(raw) ? fn.retType.toLowerCase() : raw;
        set.querySelector("value").append(xml);
        xml = set;
      }
    }
    for (const shadow of xml.querySelectorAll("shadow")) {
      if (shadow.innerHTML) continue;
      const type = shadow.getAttribute("type");
      if (type === block.attributes.blockId) continue;
      const inner = allBuiltinBlocks()[type] ?? info.blocksById[type], filled = inner && xmlOf(inner, true);
      if (filled) shadow.append(...filled.childNodes);
    }
    return xml;
  }
  const spaces = new Map(), spaceOf = fn => (fn.attributes.blockNamespace || fn.namespace).split(".")[0];
  for (const fn of info.blocks) {
    const { blockHidden, deprecated, debug } = fn.attributes;
    if (blockHidden || deprecated || debug || HIDDEN.has(fn.attributes.blockId)) continue;
    if (!spaces.has(spaceOf(fn))) spaces.set(spaceOf(fn), []);
    spaces.get(spaceOf(fn)).push(fn);
  }
  spaces.get("basic").push(allBuiltinBlocks()["pxt-on-start"]);
  const pause = getPauseUntil();
  if (pause) spaces.set(pause.attributes.blockNamespace, [...spaces.get(pause.attributes.blockNamespace) ?? [], pause]);
  for (const ns of builtIn) spaces.set(ns, [...getBuiltinCategory(ns).blocks ?? [], ...spaces.get(ns) ?? []]);

  const groupsOf = ns => (isBuiltin(ns) ? getBuiltinCategory(ns).attributes.groups ?? getBuiltinCategory(ns).groups : apis.byQName[ns]?.attributes.groups) ?? [];
  const translated = (ns, group) => apis.byQName[ns]?.attributes._locs?.[group] ?? apis.byQName[ns]?.attributes.locs?.[group] ?? lf(`{id:group}${group}`).replace(/^\{id:group\}/, "");
  function contents(ns, blocks) {
    const byWeight = blocks.toSorted((a, b) => (b.attributes.weight ?? 50) - (a.attributes.weight ?? 50)), order = groupsOf(ns), groups = new Map(order.map(g => [g, []]));
    for (const b of byWeight) {
      const group = b.attributes.group || "other";
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(b);
    }
    const used = [...groups].filter(([, list]) => list.length);
    return used.flatMap(([group, list]) => [
      ...used.length > 1 && group !== "other" ? [{ kind: "label", text: translated(ns, group) }] : [],
      ...list.map(b => xmlOf(b)).filter(Boolean).map(xml => ({ kind: "block", blockxml: Blockly.Xml.domToText(xml) })),
    ]);
  }
  function category(ns) {
    const attributes = isBuiltin(ns) ? getBuiltinCategory(ns).attributes : apis.byQName[ns]?.attributes, name = isBuiltin(ns) ? getBuiltinCategory(ns).name : attributes?.block || pxt.Util.capitalize(ns), colour = pxt.toolbox.convertColor(attributes?.color || ownColour(ns));
    const base = { kind: "category", name, colour, toolboxitemid: `calliope-${ns}` }, about = { weight: attributes?.weight ?? 50, isAdvanced: !!attributes?.advanced };
    if (ns === "variables") return { ...about, item: { ...base, custom: "CALLIOPE_VARIABLES" } };
    if (ns === "functions") return { ...about, item: { ...base, custom: "CALLIOPE_FUNCTIONS" } };
    const all = spaces.get(ns), inner = new Map();
    for (const b of all) {
      const sub = b.attributes.advanced && !isBuiltin(ns) ? words.more : b.attributes.subcategory;
      if (sub) inner.set(sub, [...inner.get(sub) ?? [], b]);
    }
    const first = contents(ns, all.filter(b => isBuiltin(ns) || !b.attributes.advanced && !b.attributes.subcategory)), more = [...inner].map(([sub, blocks]) => ({ kind: "category", name: sub, colour, contents: contents(ns, blocks) })).filter(c => c.contents.length);
    // a category of Blockly has either blocks or categories: what comes second is offered below the rest
    return { ...about, item: first.length || more.length ? { ...base, contents: [...first, ...more.flatMap(c => [{ kind: "label", text: c.name }, ...c.contents])] } : null };
  }
  let made = null;
  const toolbox = () => {
    if (made) return made;
    const all = [...spaces.keys()].filter(ns => isBuiltin(ns) || apis.byQName[ns]).map(category).filter(c => c.item).sort((a, b) => b.weight - a.weight);
    return made = { kind: "categoryToolbox", contents: [...all.filter(c => !c.isAdvanced).map(c => c.item), { kind: "category", name: words.advanced, colour: ownColour("advanced"), contents: all.filter(c => c.isAdvanced).map(c => c.item) }] };
  };

  // ---- from blocks to TypeScript

  /** Throws if not every block can be shown: MakeCode would only report that, and the next change would delete the others. */
  function load(xml, workspace) {
    const dom = Xml.textToDom(xml), count = dom.querySelectorAll("block").length, { reportException } = pxt;
    let failure = null;
    pxt.reportException = e => { failure ??= e; };
    try { makecode.domToWorkspaceNoEvents(dom, workspace); } finally { pxt.reportException = reportException; }
    if (failure) throw failure;
    if (workspace.getAllBlocks().filter(b => !b.isShadow()).length < count) throw new Error("Some blocks could not be read");
  }
  /** { ts, problems: [{ id, text }], blockAt(line) } of a workspace. */
  async function compile(workspace) {
    const result = await makecode.compileAsync(workspace, info);
    return {
      ts: result.source, problems: (result.diagnostics ?? []).map(d => ({ id: d.blockId, text: d.message })),
      blockAt: line => makecode.findBlockIdByLine(result.sourceMap, { start: line, length: 0 }) ?? null,
    };
  }
  /** The same for a file that is not on the screen. */
  async function compileText(xml) {
    const workspace = new Blockly.Workspace();
    try {
      load(xml, workspace);
      return await compile(workspace);
    } finally { workspace.dispose(); }
  }
  return {
    Blockly, toolbox, load, compile, compileText, save: workspace => makecode.saveWorkspaceXml(workspace, true),
    /** Types of blocks in a file that this Calliope does not know: they come from extensions. */
    unknown: xml => [...new Set([...Xml.textToDom(xml).querySelectorAll("block, shadow")].map(b => b.getAttribute("type")))].filter(t => !Blockly.Blocks[t]),
    options: { renderer: "pxt", plugins: { blockDragger: makecode.BlockDragger, connectionChecker: makecode.DuplicateOnDragConnectionChecker, flyoutsVerticalToolbox: makecode.CachingFlyout, connectionPreviewer: makecode.ConnectionPreviewer } },
    /** What the toolbox shows of variables and functions depends on the workspace. */
    register(workspace) {
      // the colours of the categories, for our own look
      for (const item of workspace.getToolbox()?.getToolboxItems() ?? []) item.getDiv?.()?.style.setProperty("--dot", item.getColour?.() || item.colour_ || "transparent");
      workspace.registerToolboxCategoryCallback("CALLIOPE_VARIABLES", ws => makecode.createVariablesFlyoutCategory(ws));
      workspace.registerToolboxCategoryCallback("CALLIOPE_FUNCTIONS", ws => makecode.flyoutCategory(ws));
      makecode.contextMenu?.setupWorkspaceContextMenu(workspace);
    },
    /** `ask(message, value)` resolves to a text or null; `edit({ name, parameters })` to the same with changes, or null. */
    dialogs({ ask, edit }) {
      makecode.setPrompt((message, value, done) => ask(message, value).then(done), true);
      makecode.FunctionManager.getInstance().setEditFunctionExternal(async (mutation, done) => {
        const parameters = [...mutation.querySelectorAll("arg")].map(a => ({ name: a.getAttribute("name"), type: a.getAttribute("type"), id: a.getAttribute("id") })), next = await edit({ name: mutation.getAttribute("name"), parameters });
        if (!next) return;
        const changed = Xml.createElement("mutation");
        for (const { name, value } of mutation.attributes) changed.setAttribute(name, value);
        changed.setAttribute("name", next.name);
        for (const p of next.parameters) {
          const arg = Xml.createElement("arg");
          for (const [k, v] of Object.entries({ name: p.name, id: p.id || Blockly.utils.idGenerator.genUid(), type: p.type })) arg.setAttribute(k, v);
          changed.append(arg);
        }
        done(changed);
      });
    },
  };
}
