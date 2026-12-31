// The look. Every value is a CSS variable that a page can set on the element or anywhere above it: `--codebude-accent` and so on
// (README.md lists them). Inside, the names are without the prefix.
const light = {
  "is-dark": 0,
  background: "#ffffff", panel: "#f5f5f5", text: "#000000", soft: "#57606a", line: "#a4a4a4", hover: "#dcdcdc",
  accent: "#007864", "on-accent": "#ffffff", error: "#b91c1c", good: "#15803d", here: "#fff1b8", "comment-mark": "#d97706", selection: "#cfe4df",
  "editor-background": "#ffffff", "gutter-background": "#f6f8fa", "active-line": "#0969da0d",
  keyword: "#cf222e", string: "#0a3069", number: "#0550ae", type: "#953800", comment: "#59636e",
};
const dark = {
  "is-dark": 1, // for pictures that only a filter can turn dark
  background: "#1e1e1e", panel: "#222222", text: "#f5f5f5", soft: "#a8b0b8", line: "#3c3c3c", hover: "#3c3c3c",
  accent: "#b5e3d8", "on-accent": "#10201c", error: "#f87171", good: "#4ade80", here: "#54460f", "comment-mark": "#fbbf24", selection: "#2f4f48",
  "editor-background": "#0d1117", "gutter-background": "#161b22", "active-line": "#388bfd1a",
  keyword: "#ff7b72", string: "#a5d6ff", number: "#79c0ff", type: "#ffa657", comment: "#9198a1",
};
// the full page: arranged like Scratch for Java Studio, in the colours of Hyperbook Cloud
const pageLight = {
  background: "#ffffff", panel: "#f5f5f5", text: "#000000", soft: "#595959", line: "#c8c8c8", hover: "#e6e6e6",
  accent: "#007864", "on-accent": "#ffffff", error: "#b91c1c", good: "#15803d", selection: "#c9e6df",
  "gutter-background": "#f5f5f5", "active-line": "#0078640d", keyword: "#8250df", string: "#22863a", number: "#b45309", type: "#0b7285", comment: "#59636e",
  canvas: "#ebebeb", header: "#007864", "on-header": "#ffffff", run: "#b5e3d8", "on-run": "#004c45", stop: "#b91c1c",
};
const pageDark = {
  background: "#1e1e1e", panel: "#222222", text: "#f5f5f5", soft: "#aaaaaa", line: "#3c3c3c", hover: "#333333",
  accent: "#b5e3d8", "on-accent": "#1e1e1e", error: "#f87171", good: "#4ade80", selection: "#2f4f48",
  "editor-background": "#1e1e1e", "gutter-background": "#1e1e1e", "active-line": "#b5e3d814", keyword: "#d2a8ff", string: "#a5d6a7", number: "#ffab70", type: "#7ee0d0", comment: "#969da5",
  canvas: "#161616", header: "#222222", "on-header": "#b5e3d8", run: "#b5e3d8", "on-run": "#004c45", stop: "#b91c1c",
};
const always = {
  font: "system-ui, sans-serif", "code-font": 'ui-monospace, "Cascadia Code", Consolas, monospace', "code-size": "14px",
  radius: "8px", gap: "8px", "bar-height": "36px", "output-width": "50%",
};
const variables = values => Object.entries(values).map(([name, value]) => `--${name}: var(--codebude-${name}, ${value});`).join(" ");

export const style = `
:host { ${variables({ ...always, ...light })} color-scheme: light; display: block; height: 600px; min-height: 280px; container: codebude / inline-size; font-family: var(--font); font-size: 16px; line-height: 1.4; color: var(--text); text-align: start; }
:host([theme="dark"]) { ${variables(dark)} color-scheme: dark; }
@media (prefers-color-scheme: dark) { :host([theme="auto"]) { ${variables(dark)} color-scheme: dark; } }
:host([layout="page"]) { ${variables(pageLight)} }
:host([layout="page"][theme="dark"]) { ${variables(pageDark)} }
@media (prefers-color-scheme: dark) { :host([layout="page"][theme="auto"]) { ${variables(pageDark)} } }
/* only the program */
:host([layout="player"]) { ${variables(pageLight)} height: auto; min-height: 0; }
:host([layout="player"][theme="dark"]) { ${variables(pageDark)} }
@media (prefers-color-scheme: dark) { :host([layout="player"][theme="auto"]) { ${variables(pageDark)} } }
:host([layout="player"]) #output { flex: none; }
:host([layout="player"]) #head { min-height: 48px; padding: 6px; }
:host([layout="player"]) #head button { border-radius: 6px; min-height: 36px; }
:host([layout="player"]) #status { flex: 1; color: var(--soft); }
:host([layout="player"]) #run { padding: 0 20px; background: var(--accent); color: var(--on-accent); font-weight: 600; }
:host([layout="player"]) #run:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 88%, var(--background)); }
:host([layout="player"]) :is(#run, #stop):disabled { display: none; }
:host([layout="player"]) #poster { display: grid; min-height: 240px; place-items: center; }
:host([layout="player"]) #stage { padding-block: 0; border: 0; }
:host([layout="player"]) #stage canvas { width: min(100%, var(--codebude-stage-height, 65vh) * var(--ratio)); height: auto !important; }
:host([layout="player"]) #console { min-height: 0; max-height: 60vh; overflow: auto; }
:host([layout="player"]) #poster:not([hidden]) ~ #console, :host([layout="player"]) #stage:not(:empty) + #report + #console:empty { display: none; }
:host([layout="player"]) #poster[hidden] ~ #console { min-height: 240px; }
:host([layout="player"]) #stage:not(:empty) ~ #console { min-height: 0; max-height: 25vh; }
:host([hidden]) { display: none; }
:host(:fullscreen) { height: 100% !important; padding: 12px; box-sizing: border-box; background: var(--background); }
:host([data-full]) { position: fixed; inset: 0; z-index: 2147483000; width: auto !important; height: auto !important; padding: 12px; background: var(--background); }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { cursor: not-allowed; opacity: .5; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.icon { display: block; flex: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.soft { color: var(--soft); font-size: 13px; margin: 4px 0 0; }
.space { flex: 1; }

/* ---- the frame: two cards and a splitter */
#ide { height: 100%; display: flex; flex-direction: column; gap: var(--gap); }
#before { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
#before:not(.filled) { display: none; }
#columns { flex: 1; min-height: 0; display: flex; gap: var(--gap); }
/* the tutorial: above the rest, and a card that floats on a full page */
#tutorial { flex: none; max-height: 45%; }
#tutorial .bar { align-items: center; padding-inline-start: 12px; gap: 10px; font-size: 14px; }
#tutorial .bar b { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#tutorial .bar .tool { align-self: stretch; }
#tutorial.folded .bar { border-bottom: 0; }
#tutorial.folded .bar .icon { transform: rotate(180deg); }
#tutorial .count { color: var(--soft); font-variant-numeric: tabular-nums; }
#tutorial .step { flex: 1; min-height: 0; overflow: auto; padding: 12px 14px; }
@container codebude (max-width: 760px) { :host([layout="page"]) #tutorial { max-height: 32%; } }
#tutorial .step > h2 { margin: 0 0 8px; font-size: 1.15em; line-height: 1.25; }
#tutorial .step .markdown > :last-child { margin-bottom: 0; }
#tutorial .step pre { overflow: auto; background: var(--panel); padding: 8px 10px; border-radius: 6px; }
#tutorial .step :is(img, video) { max-height: 260px; border-radius: 6px; }
#tutorial .ways { flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-top: 1px solid var(--line); }
#tutorial .ways > button { min-height: 34px; padding: 0 14px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
#tutorial .ways > button:hover:not(:disabled) { background: var(--hover); }
#tutorial .ways > .main { border-color: var(--accent); background: var(--accent); color: var(--on-accent); font-weight: 600; }
#tabs #tutorial-again { flex: none; color: var(--accent); font-size: 14px; border-inline-start: 1px solid var(--line); }
@container codebude (max-width: 760px) { #tutorial-again span { display: none; } }
#tutorial .ways > .main:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 88%, var(--background)); }
#tutorial .dots { flex: 1; display: flex; flex-wrap: wrap; justify-content: center; }
#tutorial .dots button { display: grid; place-items: center; width: 20px; height: 24px; padding: 0; border: 0; background: none; }
#tutorial .dots button::before { content: ""; width: 9px; height: 9px; border-radius: 50%; border: 1px solid var(--soft); }
#tutorial .dots [aria-current]::before { background: var(--accent); border-color: var(--accent); }
@container codebude (min-width: 761px) {
  :host([layout="page"]) #ide { position: relative; overflow: clip; }
  :host([layout="page"]) #tutorial { position: absolute; z-index: 5; width: 380px; max-height: min(520px, 100% - 120px); inset-inline-end: 18px; bottom: 42px; box-shadow: rgb(0 0 0 / .28) 0 4px 18px; }
  :host([layout="page"]) #tutorial.moved { inset-inline: auto; bottom: auto; left: max(0px, min(var(--x), 100% - 380px)); top: max(0px, min(var(--y), 100% - var(--inside, 80px))); }
  :host([layout="page"]) #tutorial .bar { cursor: move; touch-action: none; user-select: none; }
}
.card { min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--line); border-radius: var(--radius); background: var(--background); }
#output { flex: 0 0 calc(var(--split, var(--output-width)) - var(--gap) - 2px); min-width: 120px; }
#work { flex: 1 1 0; min-width: 120px; }
.splitter { flex: none; width: 4px; border-radius: 999px; background: var(--line); opacity: .45; cursor: col-resize; touch-action: none; transition: opacity .15s; }
.splitter { position: relative; z-index: 1; }
.splitter::before { content: ""; position: absolute; inset: 0 -5px; }
#lower::before { inset: -4px 0; }
.splitter:hover, .splitter:focus-visible, .resizing > .splitter { opacity: .75; }
.resizing { user-select: none; }
.bar { flex: none; display: flex; align-items: stretch; min-height: calc(var(--bar-height) + 1px); border-bottom: 1px solid var(--line); background: var(--panel); }
.bar button { display: flex; align-items: center; justify-content: center; gap: 6px; border: 0; border-radius: 0; background: none; padding: 0 12px; }
.bar button:hover:not(:disabled) { background: var(--hover); }
.bar .tool { width: 34px; padding: 0; }
#head { align-items: center; gap: 10px; padding: 0 12px; font-size: 14px; }
#head b { flex: 1; }
#status { font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#frames { margin: 0; white-space: nowrap; }
#actions button { flex: 1; min-width: 0; padding: 0 8px; background: var(--background); border-inline-end: 1px solid var(--line); white-space: nowrap; }
#actions button:last-child { border-inline-end: 0; }
/* Beside other content the buttons share the width by their labels, and a narrow card shows Pause and Stop as icons. */
#work > #actions { container: actions / inline-size; }
#work > #actions button { flex: 1 1 auto; }
#work > #actions button span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
@container actions (max-width: 430px) {
  #work > #actions:has(#test:not([hidden])) :is(#pause, #stop) { flex: 0 0 44px; }
  #work > #actions:has(#test:not([hidden])) :is(#pause, #stop) span { display: none; }
}
/* What only this type of project has beside Run (actions in types.js): narrow, they are icons, the first one last. */
@container actions (max-width: 620px) {
  #work > #actions:has(.own) :is(.own ~ .own, #pause, #stop) { flex: 0 0 44px; }
  #work > #actions:has(.own) :is(.own ~ .own, #pause, #stop) span { display: none; }
}
/* With some fonts there is only room for the words. */
@container actions (max-width: 400px) {
  #work > #actions:has(#test:not([hidden])) :is(#run, #test) { padding: 0 4px; }
  #work > #actions:has(#test:not([hidden])) :is(#run, #test) .icon { display: none; }
}
@container actions (max-width: 330px) {
  #work > #actions .own { flex: 0 0 44px; }
  #work > #actions .own span { display: none; }
}
#actions .icon { width: 16px; height: 16px; }
#views, #panels { display: flex; }
:is(#views, #panels) button { font-size: 14px; border-inline-end: 1px solid var(--line); opacity: .8; }
:is(#views, #panels) [aria-pressed="true"] { background: var(--background); box-shadow: inset 0 -2px 0 var(--accent); opacity: 1; }
#show-tree { flex: none; width: auto; padding-inline: 10px; border-inline-end: 1px solid var(--line); }
#show-tree[aria-expanded="true"] { background: var(--background); }
#tabs .error { color: var(--error); }
#toggle { font-size: 14px; border-inline-start: 1px solid var(--line); }
#toolbar { border-block: 1px solid var(--line); border-bottom: 0; background: var(--background); }
#toolbar button { width: 42px; padding: 0; border-inline-end: 1px solid var(--line); }
#toolbar #full { border-inline-end: 0; border-inline-start: 1px solid var(--line); }

/* ---- files */
#project { flex: 1; min-height: 0; display: flex; }
#project.drop { outline: 3px dashed var(--accent); outline-offset: -3px; }
#side { flex: none; width: 170px; min-width: 110px; max-width: 60%; display: flex; flex-direction: column; overflow: hidden; resize: horizontal; background: var(--panel); border-inline-end: 1px solid var(--line); }
#side .bar { min-height: 30px; }
#side .bar button { flex: 1; padding: 0; }
#side .icon { width: 15px; height: 15px; }
#tree { -webkit-user-select: none; flex: 1; min-height: 0; overflow: auto; padding: 4px 0; font-size: 13px; user-select: none; }
#tree [role="treeitem"] { display: flex; gap: 6px; align-items: baseline; padding-block: 3px; padding-inline-end: 8px; white-space: nowrap; width: max-content; min-width: 100%; cursor: pointer; }
#tree [role="treeitem"]:hover { background: var(--hover); }
#tree [aria-selected="true"] { background: var(--background); box-shadow: inset 3px 0 0 var(--accent); }
#tree .badge { flex: none; width: 14px; text-align: center; font-weight: 700; color: var(--soft); }
#tree .java .badge { color: var(--type); }
#tree .image .badge, #tree .map .badge { color: var(--good); }
#tree .sound .badge { color: var(--keyword); }
#tree .markdown .badge { color: var(--number); }
:is(#tree, #open-files) .remarked::after { content: ""; flex: none; align-self: center; width: 10px; height: 8px; margin-inline: 4px; border-radius: 3px 3px 3px 0; background: var(--comment-mark); }
#tree .error { color: var(--error); text-decoration: underline wavy; text-underline-offset: 3px; }
#tree .written { font-style: italic; }
#tree .locked span:last-child::after { content: " 🔒"; font-size: 10px; }
#content { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--editor-background); }

#open-files { flex: 0 1 auto; min-width: 0; margin-inline-end: auto; display: flex; overflow-x: auto; scrollbar-width: none; }
.opened { flex: none; display: flex; border-inline-end: 1px solid var(--line); opacity: .75; font: 13px var(--code-font); }
.opened:hover, .opened.current { opacity: 1; }
.opened.current { background: var(--background); box-shadow: inset 0 -2px 0 var(--accent); }
.opened .small { width: 22px; padding: 0; color: var(--soft); }
.opened .small:last-child { margin-inline-end: 4px; }
.opened.written { font-style: italic; }
.opened.locked button:first-child::after { content: "🔒"; font-size: 10px; }
.opened button:first-child:not(:last-child) { padding-inline-end: 4px; }
/* ---- the editor */
#editor { flex: 1; min-height: 0; }
#editor .cm-editor { height: 100%; background: var(--editor-background); color: var(--text); font-size: var(--code-size); }
#editor .cm-editor.cm-focused { outline: none; }
#editor .cm-scroller { font-family: var(--code-font); line-height: 1.55; }
#editor .cm-gutters { background: var(--gutter-background); color: var(--soft); border-inline-end: 1px solid color-mix(in srgb, var(--line) 45%, transparent); }
#editor .cm-activeLine, #editor .cm-activeLineGutter { background: var(--active-line); }
#editor .cm-activeLineGutter { color: var(--text); }
#editor .cm-cursor { border-left-color: var(--text); }
#editor .cm-selectionBackground, #editor .cm-focused .cm-selectionBackground { background: var(--selection) !important; }
#editor .cm-breakpoints { width: 18px; cursor: pointer; }
#editor .cm-breakpoints .cm-gutterElement { display: grid; place-items: center; }
#editor .cm-breakpoints .cm-gutterElement:hover::before { content: ""; width: 11px; height: 11px; border-radius: 50%; border: 1px solid var(--error); position: absolute; }
#editor .breakpoint { width: 11px; height: 11px; border-radius: 50%; background: var(--error); }
#editor .cm-line.remarked { background: color-mix(in srgb, var(--comment-mark) 22%, transparent); box-shadow: inset 3px 0 var(--comment-mark); }
#editor .cm-remarks { width: 20px; }
#editor .cm-remarks .cm-gutterElement { display: grid; place-items: center; }
#editor .can-remark .cm-remarks, #editor .remark-mark { cursor: pointer; }
#editor .can-remark .cm-remarks .cm-gutterElement:is(:hover, .cm-activeLineGutter):not(:has(.remark-mark))::before { content: "+"; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 4px; background: var(--accent); color: var(--on-accent); font: 700 13px/1 var(--font); }
#editor .can-remark .cm-remarks .cm-activeLineGutter:not(:hover)::before { opacity: .55; }
#editor .remark-mark { width: 13px; height: 10px; border-radius: 3px 3px 3px 0; background: var(--comment-mark); }
#editor .remark { box-sizing: border-box; max-width: 620px; padding: 8px 12px; border: 1px solid var(--line); border-inline-start: 3px solid var(--comment-mark); border-radius: 6px; background: var(--panel); color: var(--text); font: 14px/1.45 var(--font); white-space: normal; }
#editor .remark-place { padding: 3px 8px 7px; }
#editor .remark p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
#editor .remark .about { margin-bottom: 4px; padding: 0; color: var(--soft); font-size: 13px; }
#editor .remark code { font-family: var(--code-font); }
#editor .remark textarea { box-sizing: border-box; display: block; width: 100%; padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); color: inherit; font: inherit; resize: vertical; }
#editor .remark .buttons { display: flex; gap: 8px; margin-top: 7px; }
#editor .remark .buttons button { padding: 3px 11px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); color: inherit; font: inherit; font-size: 13px; }
#editor .remark .buttons .main { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
#editor .cm-line.here { background: var(--here); }
#editor .cm-panels, :is(#editor, .prompt) .cm-tooltip { background: var(--panel); color: var(--text); border-color: var(--line); }
:is(#editor, .prompt) .cm-tooltip-autocomplete ul li[aria-selected] { background: var(--accent); color: var(--on-accent); }
#editor .cm-diagnostic { white-space: pre-wrap; font-family: var(--font); }
#editor .cm-diagnosticAction { background: var(--accent); color: var(--on-accent); padding: 3px 9px; }
.thumbnail { display: block; max-width: 160px; max-height: 120px; min-width: 32px; object-fit: contain; image-rendering: pixelated; }

/* ---- previews */
#preview { flex: 1; min-height: 0; overflow: auto; padding: 16px; background: var(--background); }
#preview .problem { color: var(--error); }
#preview p { margin: 0 0 10px; }
#preview pre { margin: 0; font: var(--code-size)/1.5 var(--code-font); white-space: pre-wrap; overflow-wrap: anywhere; }
#preview audio { width: 100%; }
#preview .convert { padding: 5px 14px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
#preview .convert:hover { background: var(--hover); }
#preview fieldset { display: flex; flex-wrap: wrap; gap: 3px 14px; margin: 0 0 10px; padding: 4px 10px 8px; border: 1px solid var(--line); border-radius: 6px; font-size: 13px; }
#preview .map { max-width: 100%; image-rendering: pixelated; }
#preview details { margin-top: 10px; }
#preview th { text-align: start; padding: 3px 6px; }
#preview td:first-child { width: auto; }
#preview > img { max-width: 100%; background: repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 16px 16px; }
.markdown { max-width: 46em; line-height: 1.55; overflow-wrap: break-word; }
.markdown > :first-child { margin-top: 0; }
.markdown h1 { font-size: 1.6em; }
.markdown h2 { font-size: 1.3em; margin: 1.2em 0 .4em; }
.markdown h3 { font-size: 1.1em; }
.markdown :is(h1, h2, h3, h4) { line-height: 1.25; }
.markdown a { color: var(--accent); }
.markdown :is(img, video, audio) { max-width: 100%; }
.markdown code { font: .92em var(--code-font); background: var(--panel); border-radius: 4px; padding: 1px 4px; }
#preview .markdown pre { background: var(--panel); padding: 10px; border-radius: 6px; margin: 0 0 10px; }
.markdown pre code { padding: 0; }
.markdown blockquote { margin: 0 0 10px; padding: 2px 12px; border-inline-start: 4px solid var(--line); color: var(--soft); }

/* ---- diagrams */
#diagrams { flex: 1; min-height: 0; display: flex; flex-direction: column; }
#options { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; padding: 5px 10px; font-size: 13px; background: var(--panel); border-bottom: 1px solid var(--line); }
#options button { display: grid; place-items: center; min-height: 26px; padding: 2px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
#options button:hover { background: var(--hover); }
#options .icon { width: 15px; height: 15px; }
#options label { display: inline-flex; gap: 5px; align-items: center; cursor: pointer; }
input[type="checkbox"] { accent-color: var(--accent); }
#diagram { flex: 1; min-height: 0; overflow: auto; background: var(--background); cursor: grab; scrollbar-width: none; }
#diagram.moving, #diagram.moving * { cursor: grabbing; }
#diagrams .soft { margin: 0; padding: 6px 10px; }
#message { margin: 0; padding: 20px; font-size: 15px; }
.diagram { display: block; overflow: visible; font: 13px system-ui, sans-serif; }
.diagram text { fill: var(--text); }
.diagram .title { font-weight: 700; }
.diagram .stereotype { fill: var(--soft); font-size: 12px; }
.diagram .italic { font-style: italic; }
.diagram .underlined { text-decoration: underline; }
.diagram .box { cursor: grab; touch-action: none; }
.diagram .box rect { fill: var(--panel); stroke: var(--soft); }
.diagram .box line { stroke: var(--line); }
.diagram .box.object rect { fill: color-mix(in srgb, var(--accent) 9%, var(--background)); stroke: var(--accent); }
.diagram .box.faded { opacity: .65; }
.diagram .box:focus-visible { outline: none; }
.diagram .box.chosen rect, .diagram .box:focus-visible rect { stroke: var(--accent); stroke-width: 3; }
.diagram .link polyline, .diagram .link .arrow { fill: none; stroke: var(--soft); stroke-width: 1.4; }
.diagram .link .triangle { fill: var(--background); stroke: var(--soft); stroke-width: 1.4; }
.diagram .link text { fill: var(--soft); font-size: 12px; }

/* ---- output */
.keypad { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 10px auto 4px; -webkit-user-select: none; user-select: none; }
.keypad button { min-width: 52px; height: 48px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); font-size: 20px; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.keypad button:active { background: var(--accent); color: var(--on-accent); }
#stage .leave { display: none; }
/* the stage alone on the screen */
:host([data-full-stage]) { position: fixed; inset: 0; z-index: 2147483000; width: auto !important; height: auto !important; }
:host([data-full-stage]) #stage { position: fixed; inset: 0; z-index: 9; }
#stage:fullscreen, :host([data-full-stage]) #stage { display: grid !important; place-items: center; container-type: size; box-sizing: border-box; width: 100%; height: 100%; margin: 0; padding: 0 !important; border: 0; overflow: hidden; background: #000 !important; }
#stage:fullscreen canvas,
:host([data-full-stage]) #stage canvas { grid-area: 1 / 1; width: min(100cqw, 100cqh * var(--ratio)) !important; max-width: none; margin: 0 !important; outline: 0 !important; }
#stage:fullscreen .jaja-ui,
:host([data-full-stage]) #stage .jaja-ui { grid-area: 1 / 1; height: 100cqh; width: 100cqw; padding: 60px 12px 12px; overflow: auto; background: var(--panel); align-content: safe center; }
#stage:fullscreen .soft,
:host([data-full-stage]) #stage .soft { display: none; }
#stage:fullscreen .leave,
:host([data-full-stage]) #stage .leave { display: grid; place-items: center; position: absolute; top: 10px; inset-inline-end: 10px; z-index: 1; width: 40px; height: 40px; border: 0; border-radius: 50%; background: rgb(0 0 0 / .55); color: #fff; opacity: .35; }
#stage .leave:is(:hover, :focus-visible) { opacity: 1 !important; }
#stage:fullscreen .keypad,
:host([data-full-stage]) #stage .keypad { position: absolute; inset: auto 0 0; margin: 0; padding: 16px max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); justify-content: start; pointer-events: none; }
#stage:fullscreen .keypad button,
:host([data-full-stage]) #stage .keypad button { min-width: 68px; height: 64px; border-color: rgb(255 255 255 / .5); background: rgb(0 0 0 / .45); color: #fff; font-size: 24px; pointer-events: auto; }
#stage:fullscreen .keypad .first,
:host([data-full-stage]) #stage .keypad .first { margin-inline-start: auto; }
#results { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; }
#debugger { padding: 10px 12px 12px; border-bottom: 1px solid var(--line); }
#debugger .steps { display: flex; flex-wrap: wrap; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
#debugger .steps button { flex: 1; min-height: 32px; border: 0; border-inline-end: 1px solid var(--line); background: var(--background); white-space: nowrap; }
#debugger .steps button:last-child { border: 0; }
#debugger .steps button:hover { background: var(--hover); }
h2 { font-size: 14px; margin: 10px 0 4px; }
table { border-collapse: collapse; width: 100%; font: 13px/1.4 var(--code-font); }
td { border-top: 1px solid var(--line); padding: 3px 6px; vertical-align: top; overflow-wrap: anywhere; }
td:first-child { width: 45%; }
td input { width: 100%; background: var(--background); border: 1px solid var(--line); border-radius: 4px; padding: 0 5px; }
#stack button { all: unset; cursor: pointer; display: block; width: 100%; }
#stack button:focus-visible { outline: 2px solid var(--accent); }
#stack [aria-current="true"] { font-weight: 700; }
#stage:empty { display: none; }
#status.unneeded { visibility: hidden; }
#stage { padding: 12px 12px 6px; border-bottom: 1px solid var(--line); }
#stage canvas { display: block; max-width: 100%; margin: 0 auto; outline: 1px solid var(--line); }
#stage canvas { touch-action: none; -webkit-user-select: none; user-select: none; }
#stage canvas:focus { outline: 2px solid var(--accent); }
#stage .soft { text-align: center; }
/* a web project: the page fills its place */
#stage:has(.web, .sql, .typst, .ev3-view, .openscad, .blockflow-view, .asm-view) { padding: 0; }
.openscad { height: 460px; }
#stage#stage .openscad canvas { grid-area: auto; width: 100% !important; margin: 0; outline: 0; }
#stage#stage:fullscreen .openscad, :host([data-full-stage]) #stage#stage .openscad { grid-area: 1 / 1; width: 100cqw; height: 100cqh; }
#stage#stage:fullscreen .openscad .tools, :host([data-full-stage]) #stage#stage .openscad .tools { padding-inline-end: 60px; }
#visual #stage .openscad { height: auto; }
/* a drawing and its template */
#stage.behind { display: none !important; }
#compare { flex: 1; min-height: 200px; display: flex; flex-direction: column; container-type: inline-size; }
#compare[hidden] { display: none; }
#results:has(> #compare:not([hidden])) > :is(#console, #report) { display: none; }
#visual #compare { background: var(--canvas); }
.compare-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.compare-view > p { margin: auto; padding: 12px; }
/* the picture is as large as its place allows */
.compare-view .place { flex: 1; min-height: 0; margin: 12px; container-type: size; display: grid; place-items: center; }
.compare-view .pictures { position: relative; width: min(100cqw, var(--wide) * 1px, 100cqh * var(--wide) / var(--high)); aspect-ratio: var(--wide) / var(--high); outline: 1px solid var(--line); background: #fff; }
.compare-view canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.compare-view .line { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--accent); pointer-events: none; }
.compare-view .line::after { content: ""; position: absolute; top: 50%; left: 50%; width: 18px; height: 18px; margin: -9px; border: 2px solid var(--on-accent); border-radius: 50%; background: var(--accent); }
.compare-view input[type="range"] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y; }
.compare-view .pictures:has(:focus-visible) { outline: 2px solid var(--accent); }
.compare-view .side { position: absolute; bottom: 0; right: 0; padding: 2px 8px; background: color-mix(in srgb, var(--panel) 85%, transparent); color: var(--text); font-size: 12px; pointer-events: none; }
.compare-view .side:nth-last-child(2) { right: auto; left: 0; }
.compare-view .legend { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 14px; min-height: var(--bar-height); padding: 2px 12px; border-top: 1px solid var(--line); background: var(--panel); font-size: 13px; }
.compare-view .legend .soft { margin: 0; }
.compare-view label { display: flex; align-items: center; gap: 6px; min-height: 30px; cursor: pointer; }
.compare-view label input { margin: 0; accent-color: var(--accent); }
.legend button { display: flex; align-items: center; gap: 6px; min-height: 30px; padding: 0 6px; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; cursor: pointer; }
.legend button:hover { background: var(--hover); }
.legend i { width: 16px; height: 16px; border-radius: 4px; border: 1px solid var(--line); box-sizing: border-box; }
/* how close the drawing is: the number, and behind it a bar with a mark at the goal */
#score { --fill: color-mix(in srgb, var(--comment-mark) 45%, var(--background)); position: relative; align-self: center; flex: none; margin-inline: auto 12px; padding: 0 10px; border: 1px solid var(--line); border-radius: 6px; background: linear-gradient(to right, var(--fill) var(--score), var(--background) var(--score)); font-size: 13px; line-height: 22px; font-variant-numeric: tabular-nums; white-space: nowrap; }
#score[hidden], #head [hidden] { display: none; }
#score.open::after { content: ""; position: absolute; inset-block: 0; left: var(--pass); width: 2px; background: var(--text); }
#score.solved { border-color: var(--accent); background: var(--accent); color: var(--on-accent); font-weight: 600; }
#head #score { margin-inline-end: 0; }
#head:has([data-compare]:not([hidden])) { padding-inline: 0 12px; align-items: stretch; }
#head:has([data-compare]:not([hidden])) > :is(#status, .tool) { align-self: center; }
#head:has([data-compare]:not([hidden])) #status { margin-inline-start: auto; }
/* beside the tabs there is no room for how fast it runs */
#head:has([data-compare]:not([hidden])) #frames, #head #stage-full.unneeded { display: none; }
#visual #stage-full.unneeded { visibility: hidden; }
@media (pointer: coarse) { .legend button, .compare-view label { min-height: 40px; } }
:host([layout="player"]) .openscad { height: var(--codebude-stage-height, 65vh); }
.web { display: flex; flex-direction: column; width: 100%; height: 420px; overflow: hidden; }
.web .view { position: relative; flex: 1; min-height: 0; background: #fff; }
.browser { flex: none; background: var(--panel); border-bottom: 1px solid var(--line); }
.browser-tab { width: fit-content; max-width: min(260px, 80%); margin: 6px 0 0 8px; padding: 4px 14px; border-radius: 8px 8px 0 0; background: var(--background); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.browser-tab span:empty::before { content: "…"; }
.browser-bar { display: flex; align-items: center; gap: 2px; margin: 0; padding: 4px 8px; background: var(--background); }
.browser-bar button { flex: none; display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; }
.browser-bar button:hover:not(:disabled) { background: var(--hover); }
.browser-bar button:disabled { opacity: .35; cursor: default; }
/* where the IDE has a button for this already, or the way back */
.browser-bar [data-go="full"] { display: none; }
#visual #stage:not(:fullscreen) .browser-bar [data-go="full"] { display: grid; margin-left: 4px; }
:host([data-full-stage]) #visual #stage .browser-bar [data-go="full"] { display: none; }
#stage:fullscreen .browser-bar, :host([data-full-stage]) #stage .browser-bar { padding-inline-end: 60px; }
#visual > .bar[hidden] { display: none; }
.address { position: relative; flex: 1; min-width: 0; display: flex; margin-left: 4px; border: 1px solid var(--line); border-radius: 16px; background: var(--panel); }
.address:focus-within { border-color: var(--accent); background: var(--background); }
.address input { flex: 1; min-width: 0; height: 30px; padding: 0 4px 0 14px; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; outline: 0; }
.pages { position: relative; display: grid; place-items: center; width: 34px; border-radius: 0 16px 16px 0; }
.pages[hidden] { display: none; }
.pages:hover, .pages:focus-within { background: var(--hover); }
.pages select { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
@media (pointer: coarse) { .browser-bar button { width: 40px; height: 40px; } .address input { height: 38px; font-size: 16px; } .address { border-radius: 20px; } .pages { width: 42px; } }
.web iframe { display: block; width: 100%; height: 100%; border: 0; background: #fff; color-scheme: light; }
.web.clear :is(.view, iframe) { background: none; }
.web iframe.coming { position: absolute; inset: 0; visibility: hidden; }
#visual #stage .web { flex: 1; height: auto; min-height: 0; }
#stage#stage:fullscreen .web, :host([data-full-stage]) #stage#stage .web { grid-area: 1 / 1; width: 100cqw; height: 100cqh; }
:host([layout="player"]) .web { height: var(--codebude-stage-height, 65vh); }
:host([layout="player"]) .blockflow-view { height: min(var(--codebude-stage-height, 65vh), 75cqw); }
:host([layout="player"]) .typst { max-height: var(--codebude-stage-height, 65vh); }
/* small: a page, a model or a stage with sprites takes the place there is, so that nothing of it is cut off */
:host(:not([layout="page"], [layout="player"], [data-full-stage])) #stage:has(.web, .openscad, .blockflow-view):not(:fullscreen) { display: flex; flex-direction: column; flex: 1 1 440px; min-height: 285px; }
:host(:not([layout="page"], [layout="player"], [data-full-stage])) #stage:not(:fullscreen) :is(.web, .openscad, .blockflow-view) { flex: 1; min-height: 0; height: auto; }
:host(:not([layout="page"], [layout="player"])) #stage:has(.web, .openscad, .blockflow-view) ~ #console { flex: 0 0 auto; min-height: 60px; }
#console { margin: 0; flex: 1 0 auto; min-height: 90px; padding: 12px 16px; font: var(--code-size)/1.5 var(--code-font); white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; }
#console .asked { width: min(100%, 24em); padding: 2px 8px; border: 1px solid var(--accent); border-radius: 5px; background: var(--background); font: inherit; }
#console .err { color: var(--error); }
/* the console of websites and SQL: a row for each message */
#console:has(.live-console) { padding: 0; display: flex; flex-direction: column; }
.live-console { flex: 1; display: flex; flex-direction: column; line-height: 1.45; }
.live-console .rows { flex: none; }
.live-console .row { position: relative; padding: 3px 12px 3px 30px; border-bottom: 1px solid color-mix(in srgb, var(--line) 45%, transparent); overflow: hidden; }
#console .live-console .row.err { color: var(--error); }
.live-console .row.err { background: color-mix(in srgb, var(--error) 9%, var(--background)); }
.live-console .row.warn { background: color-mix(in srgb, #e0a100 13%, var(--background)); color: var(--text); }
.live-console .row::before { position: absolute; left: 10px; top: 3px; width: 14px; text-align: center; font-weight: 700; }
.live-console .row.err::before { content: "×"; }
.live-console .row.warn::before { content: "!"; color: #b27a00; }
.live-console .typed::before { content: "›"; color: var(--accent); }
.live-console .result::before { content: "‹"; color: var(--soft); }
.live-console .typed, .live-console .result { color: var(--text); }
.live-console .row[data-times]::after { content: "×" attr(data-times); display: inline-block; margin-left: 8px; padding: 0 6px; border-radius: 9px; background: var(--accent); color: var(--on-accent); font-size: 11px; line-height: 17px; text-align: center; }
#console .live-console .place { float: right; margin-left: 16px; padding: 0; border: 0; background: none; color: var(--soft); font: inherit; font-size: .9em; text-decoration: underline; text-decoration-color: transparent; }
.live-console button.place { cursor: pointer; }
#console .live-console button.place:hover, #console .live-console button.place:focus-visible { color: var(--accent); text-decoration-color: currentColor; }
.live-console .words { margin-top: 2px; color: var(--text); font-family: var(--font); white-space: normal; }
.live-console .string { color: var(--string); }
.live-console .number, .live-console .word { color: var(--number); }
.live-console .key { color: var(--type); }
.live-console .arrow { display: inline-grid; place-items: center; width: 18px; height: 18px; margin: 0 1px 0 0; padding: 0; border: 0; border-radius: 4px; background: none; color: var(--soft); vertical-align: middle; cursor: pointer; }
.live-console .arrow .icon { width: 13px; height: 13px; transition: transform .1s; }
.live-console .arrow[aria-expanded="false"] .icon { transform: rotate(-90deg); }
.live-console .head { cursor: pointer; }
.live-console .head:hover .arrow { background: var(--hover); color: var(--text); }
.live-console .tree .inside { margin-left: 8px; padding-left: 10px; border-left: 1px solid var(--line); }
.live-console .rows .inside[hidden] { display: none; }
.live-console .rows > .inside, .live-console .inside > .inside:not(.tree *) { margin-left: 20px; border-left: 1px solid var(--line); }
.live-console .group { font-weight: 700; cursor: pointer; }
.live-console .group > .arrow { margin-left: -20px; }
.live-console .table { max-height: 320px; overflow: auto; }
.live-console table { width: auto; border-collapse: collapse; margin: 3px 0; white-space: pre; }
.live-console :is(th, td) { width: auto; padding: 2px 10px; border: 1px solid var(--line); text-align: start; vertical-align: top; font-weight: 400; }
.live-console .right { text-align: end; }
.live-console thead th { position: sticky; top: 0; background: var(--panel); font-weight: 700; }
.live-console tbody th { color: var(--soft); }
.live-console .gap { position: absolute; opacity: 0; font-size: 0; }
.prompt { position: sticky; bottom: 0; z-index: 1; flex: 1 0 auto; display: flex; align-items: flex-start; gap: 4px; min-height: 34px; padding: 3px 6px 3px 10px; background: var(--background); cursor: text; }
.prompt .mark::before { content: "›"; display: inline-block; width: 16px; color: var(--accent); font-weight: 700; line-height: 28px; text-align: center; }
.prompt .line { flex: 1; min-width: 0; }
.prompt .cm-editor { height: auto; background: none; color: var(--text); }
.prompt .cm-editor.cm-focused { outline: none; }
.prompt .cm-cursor { border-left-color: var(--text); }
.prompt .cm-scroller { max-height: 160px; font: inherit; line-height: inherit; }
.prompt .cm-content { padding: 4px 0; }
.prompt .cm-line { padding: 0 2px; }
.prompt .icon-button { flex: none; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--soft); cursor: pointer; }
.prompt .icon-button:hover { background: var(--hover); color: var(--text); }
@media (pointer: coarse) { .prompt .icon-button { width: 40px; height: 40px; } .prompt .cm-content { font-size: 16px; } .live-console .arrow { width: 28px; height: 28px; } }
#console .good { color: var(--good); }
#console .note { color: var(--soft); }
button.place { all: unset; cursor: pointer; text-decoration: underline; color: var(--error); }
button.place:focus-visible { outline: 2px solid var(--accent); }
#report:not([hidden]) + #console:empty { display: none; }

/* ---- the report of a test run */
#report { --failed: #dc2626; --passed: #16a34a; --broken: #d97706; padding: 12px; font-size: 14px; }
#report .title { font-weight: 600; margin-bottom: 9px; }
#report[data-state="passed"] .title { color: var(--good); }
#report[data-state="failed"] .title { color: var(--error); }
#report .segments { display: flex; gap: 3px; height: 6px; margin-bottom: 10px; }
#report .segments span { flex: 1; border-radius: 999px; background: var(--line); }
#report ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
#report .suite { font-weight: 600; margin-top: 4px; }
#report .test { overflow: hidden; border: 1px solid var(--line); border-inline-start-width: 4px; border-radius: 6px; }
#report .test:is([data-state="pending"], [data-state="stopped"]) { opacity: .65; }
#report .head { display: flex; align-items: center; gap: 8px; padding: 6px 10px; }
#report .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
#report .status { color: var(--soft); font-size: 13px; }
#report .sign { flex: none; display: grid; place-items: center; width: 18px; height: 18px; border: 2px solid var(--line); border-radius: 50%; color: #fff; font-size: 11px; font-weight: 700; line-height: 1; }
#report [data-state="running"] .sign { border-top-color: var(--accent); animation: turn .8s linear infinite; }
#report .segments [data-state="running"] { background: var(--accent); }
@keyframes turn { to { rotate: 1turn; } }
#report .segments [data-state="passed"], #report [data-state="passed"] .sign { background: var(--passed); }
#report .segments [data-state="failed"], #report [data-state="failed"] .sign { background: var(--failed); }
#report .segments [data-state="error"], #report [data-state="error"] .sign { background: var(--broken); }
#report .test[data-state="passed"] { border-inline-start-color: var(--passed); }
#report .test[data-state="failed"] { border-inline-start-color: var(--failed); }
#report .test[data-state="error"] { border-inline-start-color: var(--broken); }
#report :is([data-state="passed"], [data-state="failed"], [data-state="error"]) .sign { border: 0; }
#report [data-state="passed"] .sign::before { content: "✓"; }
#report [data-state="failed"] .sign::before { content: "✗"; }
#report [data-state="error"] .sign::before { content: "!"; }
#report .body { padding: 8px 10px; border-top: 1px solid var(--line); background: var(--panel); font: 13px/1.5 var(--code-font); white-space: pre-wrap; overflow-wrap: anywhere; }
#report pre { margin: 0; font: inherit; white-space: pre-wrap; }
#report pre.err { color: var(--error); }
#report .message + pre, #report pre + .message { margin-top: 6px; }
#report .message { color: var(--error); }
#report .place { margin-inline-start: 10px; }

dialog { border: 1px solid var(--line); border-radius: var(--radius); background: var(--background); color: var(--text); padding: 18px; width: min(420px, 90vw); }
dialog::backdrop { background: rgb(0 0 0 / .35); }
dialog p { margin: 0 0 12px; }
dialog label { display: block; }
dialog input { display: block; width: 100%; margin: 4px 0 0; padding: 6px 9px; background: var(--background); border: 1px solid var(--line); border-radius: 6px; }
dialog .problem { color: var(--error); min-height: 1.4em; margin: 4px 0 8px; font-size: 13px; }
dialog .choices { display: flex; gap: 8px; justify-content: end; }
dialog button { padding: 5px 14px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
dialog button:hover { background: var(--hover); }
dialog button.main { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }

/* ---- quick open, go to line, search across files */
dialog.quick-open { width: min(560px, 92vw); padding: 0; overflow: hidden; }
dialog.quick-open input { display: block; width: 100%; box-sizing: border-box; padding: 10px 14px; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: var(--background); color: var(--text); font: 14px var(--code-font); outline: none; }
dialog.quick-open ul { list-style: none; margin: 0; padding: 4px; max-height: 320px; overflow-y: auto; }
dialog.quick-open li { display: flex; align-items: baseline; gap: 8px; padding: 5px 10px; border-radius: 4px; cursor: pointer; font: 13px var(--code-font); overflow: hidden; }
dialog.quick-open li.selected { background: var(--accent); color: var(--on-accent); }
dialog.quick-open li.selected .dir, dialog.quick-open li.selected mark { color: inherit; }
dialog.quick-open li:hover:not(.selected) { background: var(--hover); }
dialog.quick-open li.empty { justify-content: center; color: var(--soft); cursor: default; padding: 20px; }
dialog.quick-open li.empty:hover { background: none; }
dialog.quick-open .path { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
dialog.quick-open .dir { color: var(--soft); }
dialog.quick-open .name { font-weight: 600; }
dialog.quick-open mark { background: none; color: var(--accent); font-weight: 700; }
dialog.quick-open .open-badge { flex: none; padding: 0 6px; border-radius: 4px; background: var(--panel); color: var(--soft); font: 11px var(--font); }
dialog.quick-open li.selected .open-badge { background: color-mix(in srgb, var(--on-accent) 20%, transparent); color: var(--on-accent); }

dialog.goto-line { width: min(300px, 90vw); }
dialog.goto-line input { font-family: var(--code-font); }

dialog.search-panel { width: min(640px, 94vw); max-height: 80vh; padding: 0; overflow: hidden; }
/* Only while open: a display of its own would show the closed dialog below the IDE. */
dialog.search-panel[open] { display: flex; flex-direction: column; }
dialog.search-panel .search-head { display: flex; align-items: center; gap: 4px; padding: 8px; border-bottom: 1px solid var(--line); }
dialog.search-panel .search-head input { flex: 1; min-width: 0; padding: 6px 10px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); color: var(--text); font: 14px var(--code-font); }
dialog.search-panel .toggle-replace { flex: none; width: 28px; height: 28px; border: 0; border-radius: 4px; background: none; color: var(--soft); cursor: pointer; font-size: 14px; }
dialog.search-panel .toggle-replace:hover { background: var(--hover); }
dialog.search-panel .search-toggles { display: flex; align-items: center; gap: 2px; padding: 4px 8px; border-bottom: 1px solid var(--line); }
dialog.search-panel .toggle { min-width: 28px; height: 26px; padding: 0 6px; border: 1px solid transparent; border-radius: 4px; background: none; color: var(--soft); cursor: pointer; font: 12px var(--code-font); }
dialog.search-panel .toggle:hover { background: var(--hover); }
dialog.search-panel .toggle[aria-pressed="true"] { background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent); border-color: var(--accent); }
dialog.search-panel .search-replace { display: flex; align-items: center; gap: 4px; padding: 6px 8px; border-bottom: 1px solid var(--line); }
dialog.search-panel .search-replace input { flex: 1; min-width: 0; padding: 6px 10px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); color: var(--text); font: 14px var(--code-font); }
dialog.search-panel .replace-all { flex: none; width: 32px; height: 30px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); color: var(--text); cursor: pointer; font-size: 14px; }
dialog.search-panel .replace-all:hover:not(:disabled) { background: var(--hover); }
dialog.search-panel .search-status { padding: 6px 12px; font-size: 12px; color: var(--soft); border-bottom: 1px solid var(--line); }
dialog.search-panel .search-status.error { color: var(--error); }
dialog.search-panel .search-results { flex: 1; min-height: 0; list-style: none; margin: 0; padding: 4px; overflow-y: auto; }
dialog.search-panel .file-group button { display: flex; align-items: center; gap: 6px; width: 100%; padding: 4px 8px; border: 0; border-radius: 4px; background: none; color: var(--text); cursor: pointer; font: 13px var(--font); text-align: start; }
dialog.search-panel .file-group button:hover { background: var(--hover); }
dialog.search-panel .file-group .chevron { flex: none; width: 16px; color: var(--soft); font-size: 11px; }
dialog.search-panel .file-group .file-name { flex: none; font-weight: 600; }
dialog.search-panel .file-group .file-dir { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--soft); font-size: 12px; }
dialog.search-panel .file-group .count { flex: none; padding: 0 6px; border-radius: 999px; background: var(--panel); color: var(--soft); font-size: 11px; }
dialog.search-panel .match button { display: flex; align-items: baseline; gap: 8px; width: 100%; padding: 2px 8px 2px 28px; border: 0; border-radius: 4px; background: none; color: var(--text); cursor: pointer; text-align: start; }
dialog.search-panel .match button:hover { background: var(--hover); }
dialog.search-panel .match .line-number { flex: none; width: 32px; text-align: end; color: var(--soft); font: 12px var(--code-font); }
dialog.search-panel .match .preview { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 12px var(--code-font); }
dialog.search-panel .match mark { border-radius: 2px; background: color-mix(in srgb, var(--accent) 30%, transparent); color: var(--text); }

/* ---- the menu at a right click */
.context { position: fixed; z-index: 2147483001; left: 0; top: 0; min-width: 220px; max-width: min(560px, 96vw); max-height: min(460px, 90vh); overflow: auto; padding: 4px; border: 1px solid var(--line); border-radius: 8px; background: var(--background); color: var(--text); box-shadow: 0 4px 12px rgb(0 0 0 / .28); font: 14px var(--font); outline: none; }
.context button { display: flex; align-items: center; justify-content: space-between; gap: 24px; width: 100%; padding: 6px 10px; border: 0; border-radius: 4px; background: none; text-align: start; white-space: nowrap; }
.context button:is(:hover, :focus):enabled { background: var(--hover); outline: none; }
.context kbd { font: 13px var(--font); color: var(--soft); }
.context hr { margin: 4px -4px; border: 0; border-top: 1px solid var(--line); }
#tree { -webkit-touch-callout: none; user-select: none; }

/* ---- the full page */
:host([layout="page"]) { height: 100%; background: var(--canvas); }
:host([layout="page"]:fullscreen), :host([layout="page"][data-full]) { padding: 0; }
:host([layout="page"]) #ide { gap: 0; }
:host([layout="page"]) .card { border-color: var(--line); }
#header { flex: none; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; min-height: 52px; padding: 6px 12px; background: var(--header); color: var(--on-header); box-shadow: rgb(0 0 0 / .24) 0 1px 4px; z-index: 1; }
#header .end { display: flex; align-items: center; gap: 8px; min-width: 0; }
#header .end:last-child { justify-content: end; }
#title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#header #actions { gap: 6px; border: 0; background: none; min-height: 0; }
#header #actions button { flex: none; height: 34px; padding: 0 14px; border: 0; border-radius: 6px; background: color-mix(in srgb, var(--on-header) 16%, transparent); font-weight: 600; font-size: 14px; }
#header #actions button:hover:not(:disabled) { background: color-mix(in srgb, var(--on-header) 28%, transparent); }
#header #actions #run { background: var(--run); color: var(--on-run); }
#header #actions #run:hover:not(:disabled) { background: color-mix(in srgb, var(--run) 80%, #fff); }
#header #actions #stop:not(:disabled) { background: var(--stop); color: #fff; }
#header #actions :is(#stop, #pause) span { display: none; }
#header #actions :is(#stop, #pause) { padding: 0 9px; }
#header :focus-visible { outline-color: var(--on-header); outline-offset: 2px; }
:host([layout="page"]) #columns { padding: 6px 6px 0; gap: 6px; }
:host([layout="page"]) #side { width: 220px; }
:host([layout="page"]) #side .bar { min-height: calc(var(--bar-height) + 1px); }
#files-title { flex: 1; align-self: center; padding: 0 12px; font-size: 14px; }
:host([layout="page"]) #side .bar button { flex: none; width: 28px; }
#main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
:host([layout="page"]) #work { flex: 1 1 0; min-width: 0; min-height: 120px; }
#lower { width: auto; height: 6px; background: none; cursor: row-resize; }
#lower:hover, #lower:focus-visible { background: var(--accent); }
#bottom { flex: 0 0 var(--lower, 26%); }
#bottom.folded { flex-basis: auto; margin-top: 6px; }
#fold { transition: rotate .15s; }
.folded #fold { rotate: 180deg; }
.folded .bar { border-bottom: 0; }
#panels button { gap: 6px; }
#panels .icon { display: none; }
#count { min-width: 20px; padding: 0 6px; border-radius: 999px; font: 700 12px/18px var(--font); text-align: center; background: #2b8a3e; color: #fff; }
#count.some { background: #d63939; }
#problems { flex: 1; min-height: 0; overflow: auto; margin: 0; padding: 6px 0; list-style: none; font-size: 14px; }
#problems button { all: unset; display: block; box-sizing: border-box; width: 100%; padding: 4px 14px; cursor: pointer; color: var(--error); }
#problems button:hover { background: var(--hover); }
#problems button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
#problems small { display: block; color: var(--soft); font-size: 13px; }
#problems .echo { opacity: .6; }
.explained, .about { max-width: 460px; font-family: var(--font); white-space: normal; }
.explained p, .about p { margin: 3px 0; }
.explained small, .about small { display: block; color: var(--soft); white-space: pre-wrap; }
.about { padding: 6px 10px; }
.about code { font: 13px var(--code-font); }
#editor .cm-completionInfo .about { padding: 0; }
#visual #designer { flex: 1; min-height: 0; }
#reference { flex: 1; min-height: 0; display: flex; flex-direction: column; }
#reference[hidden] { display: none; }
#reference input { margin: 8px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
#reference .entries { flex: 1; min-height: 0; overflow: auto; padding: 0 8px 12px; }
#reference summary { display: flex; gap: 8px; align-items: baseline; padding: 7px 4px; cursor: pointer; border-top: 1px solid var(--line); }
#reference summary small, #reference .entry small, #reference .none { color: var(--soft); }
#reference .entry { padding: 7px 8px 9px; border-top: 1px dashed var(--line); }
#reference .entry code { font: 13px var(--code-font); overflow-wrap: anywhere; }
#reference .entry p { margin: 3px 0; }
#reference .entry small { display: block; }
#reference .choices { display: flex; gap: 12px; align-items: center; margin-top: 4px; font-size: 13px; }
#reference .choices button { padding: 2px 10px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); }
#reference a { color: var(--accent); }
#problems .none { padding: 14px; text-align: center; color: var(--soft); }
#bottom #debugger { flex: 1; min-height: 0; overflow: auto; border: 0; }
/* a panel of a type; while the program is paused, with the buttons for its steps */
#own { flex: 1; min-height: 0; display: flex; flex-direction: column; }
#own > * { flex: 1; min-height: 0; display: flex; flex-direction: column; }
@container codebude (min-width: 761px) { #bottom:not(.folded):has(#own:not([hidden])) { flex-basis: var(--lower, 42%); } }
#bottom #debugger.steps-only { flex: none; padding-block: 4px; }
#debugger.steps-only .tables { display: none; }
#bottom .tables { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.switch { flex: none; display: flex; align-self: center; margin: 0 8px; padding: 2px; border-radius: 8px; background: var(--hover); }
.switch button { padding: 2px 12px; border-radius: 6px; font-size: 14px; color: var(--soft); }
.bar .switch [aria-pressed="true"] { background: var(--background); color: var(--accent); box-shadow: 0 1px 2px rgb(0 0 0 / .15); }
#panes { flex: 1; min-height: 0; display: flex; }
#panes #project { min-width: 0; }
#panes .splitter { border-radius: 0; background: var(--line); opacity: 1; }
#panes .splitter:hover { background: var(--accent); }
#visual { flex: 0 0 var(--split, 46%); min-width: 0; display: flex; flex-direction: column; }
[data-show="visual"] #visual { flex: 1; }
#visual #frames { align-self: center; padding: 0 12px; }
/* the button for full screen always stays in reach */
:is(#visual > .bar, #output > .bar) { container: views / inline-size; }
#views, #panels { min-width: 0; overflow-x: auto; scrollbar-width: none; }
#views button, #panels button { flex: none; }
#stage-full { flex: none; }
@container views (max-width: 610px) { #visual #frames { display: none; } }
@container views (max-width: 640px) { #views:has([data-compare]:not([hidden])) button:nth-child(n) { padding-inline: 8px; font-size: 13px; } #visual #score .more { display: none; } }
@container views (max-width: 440px) { #views button { padding-inline: 8px; font-size: 13px; } #score .more { display: none; } }
#visual #stage { flex: 1; min-height: 0; overflow: auto; border: 0; padding: 12px; background: var(--canvas); display: flex; flex-direction: column; }
#visual #stage:has(.web, .sql, .typst, .ev3-view, .openscad, .blockflow-view, .asm-view) { padding: 0; }
#visual #stage canvas { margin: auto auto 0; }
#visual #stage .soft { margin-bottom: auto; }
#stage .empty { margin: auto; max-width: 26em; text-align: center; color: var(--soft); }
#foot { flex: none; display: flex; gap: 16px; padding: 4px 14px 5px; font-size: 12.5px; }
#foot #keys { color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ---- blocks */
#palette { flex: none; display: flex; border-inline-end: 1px solid var(--line); background: var(--panel); }
#palette .rail { width: 74px; overflow-y: auto; scrollbar-width: thin; padding: 4px; }
#palette .rail button { display: grid; justify-items: center; gap: 3px; width: 100%; padding: 6px 0; border: 0; border-radius: 8px; background: none; font-size: 11px; }
#palette .rail button:hover { background: var(--hover); }
#palette .rail [aria-pressed="true"] { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); font-weight: 700; }
#palette .rail span { width: 18px; height: 18px; border-radius: 50%; }
#palette .rail .fold { font-size: 18px; padding: 0 0 4px; }
#palette .side { display: none; width: 236px; flex-direction: column; border-inline-start: 1px solid var(--line); background: var(--background); }
#palette.open .side { display: flex; }
#palette input { margin: 8px; padding: 4px 9px; border: 1px solid var(--line); border-radius: 6px; background: var(--background); }
#palette .blocks { flex: 1; min-height: 0; overflow: auto; padding: 0 8px 12px; }
#palette h3 { margin: 12px 0 6px; font-size: 14px; }
#palette .entry { display: grid; gap: 3px; justify-items: start; width: 100%; padding: 5px 4px; border: 0; border-radius: 6px; background: none; text-align: start; cursor: grab; }
#palette .entry:hover { background: var(--hover); }
#palette code { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 11.5px var(--code-font); color: var(--soft); }
.block { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 5px; padding: 5px 9px; border-radius: 5px; background: color-mix(in srgb, var(--colour) 82%, #000); color: #fff; font-size: 12.5px; font-weight: 600; line-height: 1.3; }
.block.value { border-radius: 999px; }
.block.condition { padding-inline: 14px; clip-path: polygon(9px 0, calc(100% - 9px) 0, 100% 50%, calc(100% - 9px) 100%, 9px 100%, 0 50%); }
.block.hat { border-radius: 14px 14px 5px 5px; }
.block i { font-style: normal; padding: 1px 7px; min-width: 18px; min-height: 18px; background: #fff; color: #333; }
.block .round { border-radius: 999px; }
.block .square { border-radius: 3px; }
.block .pointed { background: rgb(0 0 0 / .25); padding: 1px 12px; }

@container codebude (max-width: 1150px) {
  #header #actions .own ~ .own { padding: 0 9px; }
  #header .own ~ .own span { display: none; }
}
@container codebude (max-width: 960px) {
  #header #actions .own { padding: 0 9px; }
  #header .own span { display: none; }
}
@container codebude (max-width: 960px) {
  #header { grid-template-columns: auto minmax(0, 1fr) auto; }
  #title { text-align: center; }
  #foot #keys { display: none; }
  #files { flex-basis: 180px; }
}
@container codebude (max-width: 760px) {
  #ide { overflow: auto; }
  /* A page that lets the element grow (Hyperbook on narrow screens) sets
     --codebude-min-height to the configured height: the stack then takes at
     least that height and grows past it when the panels' own minimums need
     more, so the page scrolls instead of panels being cut off. */
  :host(:not([layout="page"], [layout="player"])) #ide { min-height: var(--codebude-min-height, 0px); }
  #columns { flex: 1 0 auto; flex-direction: column; }
  #output { flex: 1 1 0; min-height: 200px; }
  #output:has(#stage:not(:empty), #compare:not([hidden])) { flex: 0 0 auto; max-height: var(--codebude-output-max, 90cqw); min-height: 320px; }
  /* An empty console is dead space that a narrow screen needs for the editor. */
  :host(:not([layout="page"], [layout="player"])) #console:empty { display: none; }
  #work { flex: 1 1 0; min-height: 330px; }
  .splitter { display: none; }
  #project { flex-direction: column; }
  /* Keep the full-page toolbar and panel tabs in the viewport. Each pane scrolls independently. */
  :host([layout="page"]) #columns { flex: 1; }
  :host([layout="page"]) #side { width: auto; height: auto; max-height: 28%; flex: none; }
  :host([layout="page"]) #main { min-height: 190px; }
  :host([layout="page"]) #work { min-height: 0; }
  #editor .cm-content { white-space: break-spaces; overflow-wrap: anywhere; flex-shrink: 1; }
  :host([layout="page"]) #tabs { min-height: 42px; }
  :host([layout="page"]) #show-tree, #fold { flex: none; width: 42px; }
  :host([layout="page"]) #show-tree[aria-expanded="true"] { color: var(--accent); background: var(--hover); }
  #arrangement { margin-inline: 4px; }
  #arrangement button { min-height: 32px; padding-inline: 8px; font-size: 13px; }
  #visual #stage:has(.ev3-view) { container: simulation / size; }
  #visual #stage:has(> canvas) { container-type: size; padding: 6px; }
  #visual #stage > canvas { max-width: min(100%, var(--ratio) * 100cqh); height: auto; flex: none; }
  #visual #stage:has(.keypad) > canvas { max-width: min(100%, var(--ratio) * max(80px, 100cqh - 64px)); }
  #lower { display: grid; place-items: center; height: 14px; opacity: 1; }
  #lower::after { content: ""; width: 40px; height: 4px; border-radius: 2px; background: var(--soft); }
  #lower:hover, #lower:focus-visible { background: none; }
  #lower:hover::after, #lower:focus-visible::after { background: var(--accent); }
  #bottom { flex-basis: clamp(100px, var(--lower, 36%), 62%); max-height: calc(100% - 114px); }
  #bottom:has(#diagrams:not([hidden])) { flex-basis: clamp(145px, var(--lower, 42%), 62%); }
  #panels { flex: 1; }
  #panels button { flex: 1; flex-direction: column; min-width: 0; gap: 2px; padding: 5px 1px; font-size: 12px; }
  #panels .icon { display: block; }
  #panels [aria-pressed="true"] { color: var(--accent); }
  #panels + .space { display: none; }
  #options { flex: none; flex-wrap: nowrap; overflow-x: auto; gap: 6px; padding: 4px 6px; }
  #options > :not(.space) { flex: none; }
  #options button { min-height: 32px; }
  #message { padding: 10px; font-size: 14px; overflow: auto; }
  #diagram-hint { display: none; }
  @media (max-height: 480px) {
    #foot { padding-block: 0; }
    #columns:has(> #side:not([hidden])) + #foot { display: none; }
    #panels .icon { display: none; }
    #panels button { flex-direction: row; }
    #count:not(.some) { display: none; }
    #options { padding-block: 1px; }
    #message { padding-block: 4px; }
  }
  #header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 10px; }
  #title { flex: 1 1 0; text-align: start; }
  #foot #keys { display: none; }
  #panes { flex-direction: column; }
  #designer { overflow: auto; }
  #visual { min-height: 0; flex: 0 0 56%; border-top: 1px solid var(--line); }
  #palette:not(.open) { display: none; }
  #side { width: auto; max-width: none; height: 130px; resize: none; border-inline-end: 0; border-bottom: 1px solid var(--line); }
}
/* ---- phones (#fit in index.js) */
[data-pane]:is(button), #switch { display: none; }
[data-form="solo"] button[data-pane] { display: flex; }
/* a full page: one part, and the buttons for all of them below */
:host([layout="page"]) [data-form="solo"] #arrangement, [data-form="solo"] #fold, [data-form="solo"] #lower { display: none; }
[data-form="solo"] #main { gap: 6px; }
[data-form="solo"] #bottom { flex-direction: column-reverse; }
[data-form="solo"] #bottom > .bar { border: 0; border-top: 1px solid var(--line); }
[data-form="solo"] #bottom.folded > .bar { border-top: 0; }
[data-form="solo"] #bottom.folded { margin-top: 0; }
[data-form="solo"] :is(#views, #panels) [aria-pressed="true"] { box-shadow: inset 0 2px 0 var(--accent); }
[data-form="solo"] #panels button { position: relative; min-height: 48px; font-size: clamp(10px, 3cqw, 12px); }
[data-form="solo"] #panels button:last-of-type { border-inline-end: 0; }
[data-form="solo"] #panels button > span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
:is([data-form="solo"], [data-form="wide"]) #panels .news::after { content: ""; position: absolute; top: 6px; inset-inline-start: calc(50% + 12px); width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
[data-form="wide"] #panels button { position: relative; }
[data-form="solo"][data-pane="panel"] #work { display: none; }
[data-form="solo"][data-pane="panel"] #bottom:not(.folded) { flex: 1 1 0; max-height: none; }
[data-form="solo"][data-pane="split"] #bottom:not(.folded) { flex: 0 0 56%; max-height: none; }
[data-form="solo"][data-pane="visual"] #main #tabs { display: none; }
[data-form="solo"] #visual { flex: 1; border-top: 0; }
/* beside other content: the code, or the output, below the buttons to run it */
[data-form="solo"] #switch { display: flex; align-items: center; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
#switch button { align-self: stretch; border-inline-end: 1px solid var(--line); font-size: 14px; }
#switch [aria-pressed="true"] { background: var(--background); box-shadow: inset 0 -2px 0 var(--accent); }
#switch #status { margin-inline-start: auto; padding: 0 12px; font-size: 14px; }
[data-form="solo"][data-pane="code"] #output { display: none; }
[data-form="solo"][data-pane="visual"] #columns #output#output { flex: 1 1 0; max-height: none; }
[data-form="solo"] #output > .bar { min-height: 37px; }
[data-form="solo"][data-pane="visual"] #work:has(> #actions) { order: -1; flex: none; min-height: 0; }
[data-form="solo"][data-pane="visual"] #work > #actions { border-bottom: 0; }
[data-form="solo"][data-pane="visual"] #work > #actions ~ * { display: none; }
[data-form="solo"] #output-title { visibility: hidden; }
/* a phone on its side */
[data-form="wide"] #panes { flex-direction: row; }
[data-form="wide"] #visual { flex: 0 0 var(--split, 50%); border-top: 0; border-inline-start: 1px solid var(--line); }
[data-form="wide"] #header { min-height: 44px; padding-block: 3px; }
[data-form="wide"] #foot { display: none; }
[data-form="wide"] #columns { padding-bottom: 6px; }
[data-form="wide"] #bottom:not(.folded) { flex-basis: 48%; max-height: none; }
[data-form="wide"] #panels .icon { display: none; }
/* Keep the EV3 controls beside the world when the blocks share the screen. */
@container simulation (max-width: 400px) {
  #stage .ev3-view .front { padding: 6px; gap: 8px; }
  #stage .ev3-view .display { width: min(178px, 43cqw); height: auto; border-width: 4px; }
}
@container simulation (max-height: 360px) {
  #stage .ev3-view { display: grid; grid-template: auto minmax(100px, 1fr) / minmax(0, 1fr) auto; }
  #stage .ev3-view .top { gap: 6px; padding: 4px; font-size: 13px; }
  #stage .ev3-view .top button { padding-inline: 5px; }
  #stage .ev3-view .place { min-height: 0; }
  #stage .ev3-view .front { grid-area: 1 / 2 / 3; flex-direction: column; padding: 4px; gap: 4px; border: 0; }
  #stage .ev3-view .display { width: clamp(60px, 100cqh - 118px, 126px); height: auto; border-width: 4px; }
  #stage .ev3-view .keys { grid-template: repeat(3, 32px) / repeat(3, 32px); padding: 3px; }
}
@container codebude (max-width: 560px) {
  #title { display: none; }
  #header #actions button { padding: 0 10px; min-height: 38px; }
  #header #test span { display: none; }
  #header #actions #test { width: 38px; }
}
@container codebude (max-width: 350px) {
  #header { padding-inline: 6px; }
  #header #actions:has(#test:not([hidden])) #run span { display: none; }
  #panels:has([data-panel="debugger"]:not([hidden])) button { font-size: 10px; }
  #arrangement button { padding-inline: 5px; }
}
/* fingers: larger targets, and no text below 16 px, because Safari zooms into those when they get the focus */
@media (pointer: coarse) {
  :host { --code-size: var(--codebude-code-size, 16px); --bar-height: var(--codebude-bar-height, 44px); }
  .bar .tool { width: 44px; }
  :host([layout="page"]) #header #actions button { min-width: 44px; height: 44px; }
  :host([layout="page"]) #show-tree { width: 44px; }
  :host([layout="page"]) #work > #tabs { min-height: calc(var(--bar-height) + 1px); }
  .switch button, #arrangement button { min-height: 36px; }
  input { font-size: 16px !important; }
  .splitter::before { inset: 0 -12px; }
  #lower::before { inset: -10px 0; }
  @container codebude (max-width: 760px) { #lower::before { inset: -4px 0; } }
  @container codebude (max-width: 350px) { :host([layout="page"]) #header #actions button { min-width: 40px; padding: 0 9px; } }
  .opened .small { width: 32px; font-size: 17px; }
  #tree [role="treeitem"] { padding-block: 7px; }
  #editor .cm-breakpoints { width: 26px; }
  :host([layout="page"]) #side .bar button { width: 40px; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
@media print { #actions, #toolbar, .splitter { display: none; } }
`;
