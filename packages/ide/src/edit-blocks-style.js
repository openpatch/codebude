// What the editors for blocks look like, for robots and for the Calliope. Without Blockly: each of them brings its own.
/** For the page: Blockly is outside of the shadow root. */
export const headStyle = `
/* isolated: Blockly's toolbox would lie on the menus of the page */
codebude-ide > .codebude-blocks { position: absolute; inset: 0; isolation: isolate; font: 14px/1.4 system-ui, sans-serif; }
.codebude-blocks .blocklySvg { background: var(--background, #fff); outline: none; }
.codebude-blocks .blocklyMainBackground { stroke: none; }
.codebude-blocks .blocklyGridPattern line, .codebude-blocks pattern line { stroke: var(--line, #ccc); }
.codebude-blocks .blocklyToolbox { background: var(--panel, #f5f5f5); border-inline-end: 1px solid var(--line, #ddd); padding: 4px 0; color: var(--text, #222); scrollbar-width: thin; }
.codebude-blocks .blocklyToolboxCategory { height: auto; margin: 0; padding: 5px 4px; border: 0 !important; border-radius: 0; line-height: 1.2; }
.codebude-blocks .blocklyToolboxCategory:hover { background: var(--hover, #eee) !important; }
.codebude-blocks .blocklyToolboxSelected, .codebude-blocks .blocklyToolboxSelected:hover { background: var(--hover, #eee) !important; }
.codebude-blocks .blocklyTreeRowContentContainer { display: flex; flex-direction: column; align-items: center; gap: 3px; pointer-events: none; }
.codebude-blocks .blocklyToolboxCategoryIcon { width: 18px; height: 18px; border-radius: 50%; background: var(--dot); visibility: visible; }
.codebude-blocks .blocklyToolboxCategoryContainer { height: auto; }
.codebude-blocks .blocklyToolboxCategoryLabel { font: 11.5px/1.2 system-ui, sans-serif; color: var(--text, #222); }
.codebude-blocks .blocklyFlyoutBackground { fill: var(--panel, #f5f5f5); fill-opacity: .97; }
.codebude-blocks .blocklyFlyoutButton .blocklyText, .codebude-blocks .blocklyFlyoutButton text { fill: var(--text, #222) !important; }
.codebude-blocks .blocklyFlyoutButtonBackground { fill: var(--background, #fff); stroke: var(--line, #ccc); }
.codebude-blocks .blocklyFlyoutButtonShadow { fill: none; }
.codebude-blocks .blocklyScrollbarHandle { fill: var(--soft, #888); fill-opacity: .35; }
.codebude-blocks .runs > .blocklyPath { stroke: #ffd84a; stroke-width: 3px; }
.codebude-blocks .wrong > .blocklyPath { stroke: #d02020; stroke-width: 3px; stroke-dasharray: 7 4; }
.codebude-blocks .blocklyBubble .blocklyDraggable { fill: #f2cf45; stroke: #d9b52e; }
.codebude-blocks .blocklyBubbleTail { display: none; }
/* the button that keeps the blocks beside the program, see fold-blocks.js */
.codebude-blocks:has(> .fold-blocks):not(.narrow) .blocklyToolbox { height: calc(100% - 36px) !important; }
.codebude-blocks > .fold-blocks { position: absolute; left: 0; bottom: 0; z-index: 71; width: var(--kinds, 72px); height: 36px; display: grid; place-items: center; padding: 0; border: 0; border-top: 1px solid var(--line, #ddd); border-right: 1px solid var(--line, #ddd); background: var(--panel, #f5f5f5); color: var(--accent, #007864); cursor: pointer; }
.codebude-blocks > .fold-blocks:hover { background: var(--hover, #eee); }
.codebude-blocks > .fold-blocks svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.codebude-blocks > .fold-blocks[aria-expanded=false] svg { transform: rotate(180deg); }
.codebude-blocks > .fold-blocks:focus-visible { outline: 2px solid var(--accent, #007864); outline-offset: -2px; }
.codebude-blocks.narrow > .fold-blocks { display: none; }
.codebude-blocks .blocklyTextarea, .codebude-blocks .blocklyCommentTextarea { background: #fff7cf !important; color: #333 !important; font: 14px/1.35 system-ui, sans-serif; }
`;
export const blocksStyle = `
.blocks-editor { position: relative; }
.ports { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 5px 8px; border-bottom: 1px solid var(--line); background: var(--panel); }
.tool .ports button.port { display: grid; grid-template: "name icon" 22px "value value" 16px / 11px 24px; column-gap: 3px; flex: none; min-width: 58px; height: 46px; padding: 3px 6px; justify-content: center; line-height: 1; }
.ports .port b { grid-area: name; font-weight: 600; font-size: 13px; color: var(--soft); align-self: center; }
.tool .ports .port svg { grid-area: icon; width: 24px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.ports .port span { grid-area: value; font-size: 12px; font-variant-numeric: tabular-nums; color: light-dark(#1769c2, #7db8f5); text-align: center; }
.ports .port.none svg { color: var(--soft); opacity: .55; }
.ports .port.other { outline: 1.5px dashed var(--error); outline-offset: -2px; }
.ports .devices { display: contents; }
.ports .controls { flex: 1 0 auto; display: flex; align-items: center; justify-content: end; gap: 4px; }
.robot-says { flex: none; display: flex; align-items: center; gap: 10px; min-height: 30px; padding: 3px 12px; border-bottom: 1px solid var(--line); background: color-mix(in srgb, var(--accent) 10%, var(--background)); }
.robot-says.bad { background: color-mix(in srgb, var(--error) 12%, var(--background)); }
.robot-says[hidden] { display: none; }
.robot-says span { flex: 1; }
.blocks-place { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.blocks-editor .view-controls { position: absolute; inset: auto 14px 12px auto; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); }
@container editor (max-width: 600px) {
  .ports { padding: 2px 4px; }
  .ports .devices { display: flex; gap: 2px; overflow-x: auto; flex: 1 1 100%; }
  .ports .controls { overflow-x: auto; flex: 1 1 100%; justify-content: start; }
  .ports .controls button { flex: none; }
  .tool .ports button.port { min-width: 48px; padding-inline: 3px; }
  .tool .ports button.none { min-width: 36px; grid-template-columns: 10px 15px; }
  .tool .ports .none svg { width: 15px; }
  .blocks-editor .view-controls { inset: auto 4px 4px auto; }
}
@container editor (max-width: 380px) {
  .ports { flex-wrap: nowrap; overflow-x: auto; }
  .ports .devices, .ports .controls { flex: none; }
}
`;
