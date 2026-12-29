// What is where. "compact" is for a page with other content: output, files as tabs, editor.
// "page" is for an app that fills the window: files, blocks, editor, stage and reference, and a panel below.
import { hasIcon, icon } from "./icons.js";

const tool = id => `<button id="${id}" class="tool" part="tool ${id}">${icon({ "show-tree": "tree", "library-open": "library" }[id] ?? id)}</button>`;
export const action = id => `<button id="${id}" part="button ${id}" disabled>${hasIcon(id) ? icon(id) : ""}<span></span></button>`;

const actions = `<div id="actions" class="bar" part="bar actions">${action("run")}${action("test")}${action("pause")}${action("stop")}</div>`;
const debug = `
  <section id="debugger" part="debugger" hidden>
    <div class="steps"><button data-step="" part="button"></button><button data-step="over" part="button"></button><button data-step="into" part="button"></button><button data-step="out" part="button"></button></div>
    <div class="tables"><div><h2 id="stack-title"></h2><table id="stack"></table></div>
    <div><h2 id="variables-title"></h2><table id="variables"></table><p id="no-variables" class="soft"></p></div></div>
  </section>`;
const text = `<div id="report" part="report" hidden></div><pre id="console" tabindex="0" role="log" part="console"></pre>`;
const content = `<div id="content"><div id="editor" part="editor"></div><div id="preview" tabindex="0" part="preview" hidden></div></div>`;
const splitter = `<div id="splitter" class="splitter" part="splitter" role="separator" aria-orientation="vertical" tabindex="0"></div>`;
const rest = `
  <dialog part="dialog"><form method="dialog"><p></p><label><span></span><input autocomplete="off" spellcheck="false"></label><div class="problem" role="alert"></div>
    <div class="choices"><button type="button" id="cancel" part="button"></button><button id="ok" class="main" part="button"></button></div></form></dialog>
  <input id="chooser" type="file" multiple hidden>
  <input id="archive" type="file" accept=".zip,application/zip" hidden>`;

export const compact = `
<div id="ide" part="ide">
  <div id="before" part="before"><slot name="before"></slot></div>
  <section id="tutorial" class="card" part="tutorial" role="region" hidden></section>
  <div id="switch" class="bar" part="bar switch"><button data-pane="code" part="tab"><span></span></button><button data-pane="visual" part="tab"><span></span></button></div>
  <div id="columns">
    <section id="output" class="card" part="card output">
      <div id="head" class="bar" part="bar output-bar"><b id="output-title"></b><span id="views" role="group"><button data-compare="yours" part="tab" hidden></button><button data-compare="target" part="tab" hidden></button><button data-compare="both" part="tab" hidden></button></span><span id="score" role="status" part="score" hidden></span><span id="status" role="status" part="status"></span><span id="frames" class="soft"></span>${tool("stage-full")}</div>
      <div id="results">${debug}<div id="compare" part="compare" hidden></div><div id="stage" part="stage"></div>${text}</div>
    </section>
    ${splitter}
    <section id="work" class="card" part="card work">
      ${actions}
      <div id="tabs" class="bar" part="bar tabs">${tool("show-tree")}<span id="open-files" role="tablist"></span><button id="toggle" part="tab" hidden></button><button id="tutorial-again" part="tab" hidden>${icon("tutorial")}<span></span></button></div>
      <div id="project">
        <div id="side" part="files" hidden><div class="bar">${tool("new")}${tool("library-open")}${tool("upload")}${tool("rename")}${tool("remove")}</div><div id="tree" role="tree" part="tree"></div></div>
        ${content}
      </div>
      <div id="toolbar" class="bar" part="bar toolbar">${tool("reset")}${tool("open")}${tool("download")}<span class="space"></span><slot name="after"></slot>${tool("full")}</div>
    </section>
  </div>${rest}
</div>`;

/** "player": only what a program shows, for people who want to use it. The rest is there, but not seen. */
export const player = `
<div id="ide" part="ide">
  <section id="output" class="card" part="card output">
    <div id="head" class="bar" part="bar output-bar">${action("run")}${action("stop")}<span id="status" role="status" part="status"></span>${tool("stage-full")}</div>
    <div id="results"><div id="poster"><slot name="poster"></slot></div><div id="stage" part="stage"></div>${text}</div>
  </section>
  <div id="before" hidden><slot name="before"></slot></div>
  <div hidden>${content}</div>${rest}
</div>`;

export const page = `
<div id="ide" part="ide">
  <header id="header" part="header"><div class="end"><slot name="before"></slot></div><b id="title" part="title"></b><div class="end">${actions}<slot name="after"></slot></div></header>
  <section id="tutorial" class="card" part="tutorial" role="region" hidden></section>
  <div id="columns">
    <section id="side" class="card" part="card files"><div class="bar"><b id="files-title"></b>${tool("new")}${tool("library-open")}${tool("upload")}${tool("rename")}${tool("remove")}</div><div id="tree" role="tree" part="tree"></div></section>
    <div id="main">
      <section id="work" class="card" part="card work">
        <div id="tabs" class="bar" part="bar tabs">
          ${tool("show-tree")}<span id="open-files" role="tablist"></span><button id="toggle" part="tab" hidden></button><button id="tutorial-again" part="tab" hidden>${icon("tutorial")}<span></span></button>
          <span id="arrangement" class="switch" role="group"><button data-show="code"></button><button data-show="both"></button><button data-show="visual"></button></span>
        </div>
        <div id="panes">
          <div id="palette" part="palette" hidden></div>
          <div id="project">${content}</div>
          ${splitter}
          <div id="visual">
            <div class="bar"><span id="views" role="group"><button data-view="stage" part="tab"></button><button data-compare="target" part="tab" hidden></button><button data-compare="both" part="tab" hidden></button><button data-view="reference" part="tab"></button></span><span class="space"></span><span id="score" role="status" part="score" hidden></span><span id="frames" class="soft"></span>${tool("stage-full")}</div>
            <div id="compare" part="compare" hidden></div>
            <div id="stage" part="stage"></div>
            <div id="designer" part="designer" hidden></div>
            <div id="reference" part="reference" hidden></div>
          </div>
        </div>
      </section>
      <div id="lower" class="splitter" part="splitter" role="separator" aria-orientation="horizontal" tabindex="0"></div>
      <section id="bottom" class="card" part="card bottom">
        <div class="bar"><span id="panels" role="group"><button data-pane="code" part="tab">${icon("code")}<span></span></button><button data-pane="visual" part="tab">${icon("stage")}<span></span></button><button data-panel="problems" part="tab"><i id="count"></i><span></span></button><button data-panel="console" part="tab">${icon("console")}<span></span></button><button data-panel="classes" part="tab">${icon("classes")}<span></span></button><button data-panel="objects" part="tab">${icon("objects")}<span></span></button><button data-panel="debugger" part="tab" hidden>${icon("debugger")}<span></span></button></span><span class="space"></span>${tool("fold")}</div>
        <ul id="problems" part="problems"></ul>
        <div id="results" hidden>${text}</div>
        ${debug}
        <div id="own" part="own" hidden></div>
        <div id="diagrams" part="diagrams" hidden>
          <div id="options">
            <label class="classes"><input type="checkbox" id="attributes" checked><span></span></label>
            <label class="classes"><input type="checkbox" id="methods" checked><span></span></label>
            <label class="classes"><input type="checkbox" id="library" checked><span></span></label>
            <label class="objects"><input type="checkbox" id="live" checked><span></span></label>
            <button id="read" class="objects"></button>
            <span class="space"></span>
            <button id="arrange" hidden></button>${tool("smaller")}${tool("bigger")}${tool("whole")}${tool("picture")}
          </div>
          <p id="message" hidden></p>
          <div id="diagram" part="diagram"></div>
          <p id="diagram-hint" class="soft"></p>
        </div>
      </section>
    </div>
  </div>
  <footer id="foot" part="foot"><span id="status" role="status" part="status"></span><span class="space"></span><span id="keys"></span></footer>${rest}
</div>`;
