// Scratch's blocks beside the editor of the full page: click one, or drag it into the code.
const colours = { motion: "#4c97ff", looks: "#9966ff", sound: "#cf63cf", events: "#ffbf00", control: "#ffab19", sensing: "#5cb1d6", operators: "#59c059", pen: "#0fbd8c", clock: "#4cbfe6" };
const pairs = { "(": ")", "[": "]", "<": ">" };

/** Draws a block as Scratch does: `move (10) steps`, with its slots. */
function draw(block, category) {
  const node = document.createElement("span"), wrapped = (block[0] === "(" || block[0] === "<") && closing(block, 0) === block.length - 1;
  node.className = "block" + (wrapped ? block[0] === "(" ? " value" : " condition" : block.startsWith("when ") ? " hat" : "");
  node.style.setProperty("--colour", colours[category]);
  const text = wrapped ? block.slice(1, -1) : block;
  let words = "";
  const flush = () => {
    if (words.trim()) node.append(words.trim());
    words = "";
  };
  for (let i = 0; i < text.length; i++) {
    const end = pairs[text[i]] ? closing(text, i) : -1;
    if (end < 0) {
      words += text[i];
      continue;
    }
    flush();
    const slot = document.createElement("i");
    slot.className = { "(": "round", "[": "square", "<": "pointed" }[text[i]];
    slot.textContent = text.slice(i + 1, end).replace(/ v$/, " ▾") || " ";
    node.append(slot);
    i = end;
  }
  flush();
  return node;
}

function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === text[open]) depth++;
    else if (text[i] === pairs[text[open]] && --depth === 0) return i;
  }
  return -1;
}

export class Palette {
  #box; #list; #rail; #search; #blocks = []; #text = null; #kind = null; #onInsert; #isOpen = true;

  /** `onInsert(code)`: a block was clicked. A dragged block carries its code as `text/x-codebude-block`. */
  constructor(box, onInsert) {
    this.#box = box;
    this.#onInsert = onInsert;
    this.#rail = document.createElement("div");
    this.#rail.className = "rail";
    this.#search = Object.assign(document.createElement("input"), { type: "search", spellcheck: false, oninput: () => this.#fill() });
    this.#list = document.createElement("div");
    this.#list.className = "blocks";
    const side = document.createElement("div");
    side.className = "side";
    side.append(this.#search, this.#list);
    box.replaceChildren(this.#rail, side);
    this.#list.onscroll = () => this.#follow();
    this.open = false;
  }

  /** `kind`: "Sprite", "Stage" or null, the class in the editor. */
  show(blocks, text, kind) {
    if (blocks === this.#blocks && text === this.#text && kind === this.#kind) return;
    [this.#blocks, this.#text, this.#kind] = [blocks, text, kind];
    this.#search.placeholder = this.#search.ariaLabel = text.searchBlocks;
    const fold = document.createElement("button");
    fold.className = "fold";
    fold.textContent = this.#isOpen ? "«" : "»";
    fold.title = fold.ariaLabel = text.blocks;
    fold.ariaExpanded = String(this.#isOpen);
    fold.onclick = () => { this.open = !this.#isOpen; };
    this.#rail.replaceChildren(fold, ...[...new Set(blocks.map(b => b.category))].map(category => {
      const button = document.createElement("button"), dot = document.createElement("span");
      dot.style.background = colours[category];
      button.dataset.category = category;
      button.append(dot, text.blockCategories[category]);
      button.onclick = () => {
        this.open = true;
        this.#search.value = "";
        this.#fill();
        const heading = this.#list.querySelector(`h3[data-category="${category}"]`);
        if (heading) this.#list.scrollTop = heading.offsetTop - this.#list.offsetTop;
        this.#mark(category);
      };
      return button;
    }));
    this.#fill();
  }

  get open() { return this.#isOpen; }
  set open(on) {
    this.#isOpen = on;
    this.#box.classList.toggle("open", on);
    const fold = this.#rail.querySelector(".fold");
    if (!fold) return;
    fold.textContent = on ? "«" : "»";
    fold.ariaExpanded = String(on);
    this.#follow();
  }

  #fill() {
    const T = this.#text, wanted = this.#search.value.trim().toLowerCase(), nodes = [];
    let last = null;
    for (const b of this.#blocks) {
      if (b.in && this.#kind && b.in !== this.#kind || wanted && !(b.block + b.code).toLowerCase().includes(wanted)) continue;
      if (b.category !== last) {
        const heading = document.createElement("h3");
        heading.dataset.category = last = b.category;
        heading.textContent = T.blockCategories[last];
        nodes.push(heading);
      }
      // not a <button>: Firefox does not let those be dragged
      const button = document.createElement("div"), code = document.createElement("code");
      code.textContent = b.code.split("\n").find(l => !l.startsWith("@"));
      button.append(draw(b.block, b.category), code);
      button.title = (T.isGerman ? b.de ?? b.about : b.about) ?? "";
      button.className = "entry";
      button.role = "button";
      button.tabIndex = 0;
      button.onkeydown = e => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        this.#onInsert(b.code);
      };
      button.draggable = true;
      button.ondragstart = e => {
        e.dataTransfer.setData("text/x-codebude-block", b.code);
        e.dataTransfer.effectAllowed = "copy";
      };
      button.onclick = () => this.#onInsert(b.code);
      nodes.push(button);
    }
    this.#list.replaceChildren(...nodes);
    this.#list.scrollTop = 0;
    this.#follow();
  }

  #follow() {
    if (!this.#isOpen) return this.#mark(null);
    const top = this.#list.scrollTop + this.#list.offsetTop + 8;
    this.#mark([...this.#list.querySelectorAll("h3")].filter(h => h.offsetTop <= top).at(-1)?.dataset.category);
  }
  #mark(category) { for (const b of this.#rail.querySelectorAll("[data-category]")) b.ariaPressed = String(b.dataset.category === category); }
}
