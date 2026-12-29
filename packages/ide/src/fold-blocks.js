// The button below the kinds of blocks, for robots and the Calliope: whether the blocks to choose from stay beside the program, or come only when somebody chooses a kind.
// Without Blockly: each editor brings its own. The blocks for sprites have the same button, in the package blockflow, and the browser remembers one choice for all.
import { button } from "./edit-parts.js";

const KEY = "codebude-ide/blocks-folded", NARROW = 520;
/** Folded until somebody wants it differently. */
let folded = true;
const isFolded = () => {
  try { return localStorage[KEY] === undefined ? folded : localStorage[KEY] === "true"; } catch { return folded; }
};

/** `box`: the element around the blocks. The workspace needs a toolbox. */
export function foldable(Blockly, ws, box, isGerman) {
  const toolbox = ws.getToolbox(), flyout = toolbox.getFlyout(), metrics = ws.getMetricsManager();
  let last = null, room = 0;
  const isPinned = () => !isFolded() && box.clientWidth >= NARROW;

  // Blockly itself makes room for blocks that stay, but as much as this kind needs: the program would jump with each kind
  const measured = metrics.getFlyoutMetrics.bind(metrics);
  metrics.getFlyoutMetrics = (...o) => ({ ...measured(...o), ...!flyout.autoClose && { width: room } });
  const setRoom = next => {
    if (next === room) return;
    room = next;
    const { scrollX, scrollY } = ws;
    Blockly.svgResize(ws);
    ws.resize();
    ws.scroll(scrollX, scrollY);
    ws.recordDragTargets();
  };

  /** Something is always open while the blocks stay. A kind that only holds other kinds has no blocks of its own. */
  const keepOpen = () => {
    if (!ws.rendered || !box.clientWidth || !isPinned()) return;
    const chosen = toolbox.getSelectedItem();
    if (chosen && flyout.isVisible()) last = chosen;
    else toolbox.setSelectedItem(last ?? toolbox.getToolboxItems().find(i => i.isSelectable() && !i.isCollapsible?.()));
    // the program does not jump with each kind: the place only grows
    setRoom(Math.round(Math.min(box.clientWidth / 2, Math.max(room, flyout.getWidth()))));
  };
  const show = () => {
    if (!ws.rendered || !box.clientWidth) return;
    const isStaying = isPinned();
    box.classList.toggle("narrow", box.clientWidth < NARROW);
    box.style.setProperty("--kinds", toolbox.getWidth() + "px");
    fold.ariaExpanded = String(isStaying);
    fold.title = fold.ariaLabel = isStaying ? isGerman ? "Blöcke einklappen, nur die Kategorien zeigen" : "Hide the blocks, show only the categories" : isGerman ? "Blöcke immer zeigen" : "Always show the blocks";
    if (isStaying === !flyout.autoClose) return void keepOpen();
    flyout.autoClose = !isStaying;
    if (isStaying) return keepOpen();
    toolbox.clearSelection();
    setRoom(0);
  };
  const fold = button("fold-blocks", "", () => {
    folded = !isFolded();
    try { localStorage[KEY] = folded; } catch { /* then it is forgotten */ }
    show();
  });
  fold.classList.add("fold-blocks");
  box.append(fold);
  ws.addChangeListener(e => { if (e.type === Blockly.Events.TOOLBOX_ITEM_SELECT) keepOpen(); });
  new ResizeObserver(show).observe(box);
  show();
}
