import type { Message } from "@code-bude/jaja";
import type { Files, Library, Session, Step } from "@code-bude/jaja";

export type Assets = Record<string, string | URL | Uint8Array>;

export interface IdeState {
  /** The compiler is loaded. */
  ready: boolean;
  /** Compiling or loading. */
  busy: boolean;
  running: boolean;
  paused: boolean;
  /** Number of errors in the program. */
  errors: number;
  status: string;
  frames: string;
  console: string;
  /** Results of the last run of the tests, or null. */
  tests: TestResult[] | null;
  /** How close the last drawing is to its template, or null. */
  compare: CompareResult | null;
}

/** Percent, all together and in parts. `isSolved`: `pass` is reached. */
export interface CompareResult { score: number; pass: number; isSolved: boolean; parts: { colour: number; outline: number; area: number } }

/** What the program is to draw: `picture`, or what it draws with the files of `solution` in place of its own. */
export interface Template {
  solution?: Files;
  /** Address or contents of a picture, as `drawing()` makes it. */
  picture?: string | Uint8Array;
  /** From how many percent on it is solved; 95 without it. */
  pass?: number;
  /** p5.js: after how many frames the pictures are compared; 1 without it. */
  frame?: number;
}

export interface TestResult {
  suite: string;
  test: string;
  /** From `@DisplayName`, otherwise the method's name. */
  name: string;
  /** "error": the test does not compile, for example because the program lacks a method. */
  state: "pending" | "running" | "passed" | "failed" | "error" | "stopped";
  message: string;
}

/** `now`: where it is in the code as it is now. */
export interface Comment { id?: string; file: string; line: number; code?: string; text: string; isDone?: boolean; now?: { file: string; line: number; code: string } }
export type Command = "debug-mode" | "new" | "new-picture" | "new-drawing" | "new-sound" | "new-map" | "new-tutorial" | "insert-picture" | "insert-sound" | "rename-symbol" | "upload" | "rename" | "remove" | "open" | "export" | "export-html" | "export-web" | "export-pdf" | "export-stl" | "export-gb" | "export-database" | "reset" | "full" | "stage-full" | "undo" | "redo" | "find" | "comment" | "quick-open" | "goto-line" | "search-files" | "to-board" | "to-file";

/** What a user has changed in a project: plain data that can be stored as JSON. */
export interface Changes {
  version: 1;
  files: Files;
  assets: Record<string, { data: string } | { url: string } | { from: string }>;
  removed: string[];
  /** Files the program has written, as base64. */
  written: Record<string, string>;
  places: [string, { x: number; y: number }][];
}

/** Keeps the changes somewhere else than in this browser's localStorage. `null`: there are none. */
export interface Storage {
  load(): Changes | null | undefined | Promise<Changes | null | undefined>;
  save(changes: Changes | null): unknown;
}

export interface Project {
  /** Java files and other text by path. */
  files: Files;
  /** Pictures, sounds and other files by path: addresses or contents. */
  assets?: Assets;
  /** The folder the program is started in. */
  folder?: string;
  /** Files that are compiled but not shown. */
  hidden?: string[];
  /** Files that are shown but cannot be changed. */
  readonly?: string[];
  /** Python: names on pypi.org, or addresses of wheels. Typst: "@local/name:1.0.0" → address of its .tar.gz. */
  packages?: string[] | Record<string, string> | null;
  /** The step the tutorial begins with, from 1, or 0: hidden, with a button that starts it. A tutorial is the file tutorial.md: every heading with ## begins a step. */
  step?: number;
  /** A drawing to copy: the reader sees the template, and how close the program has come. */
  compare?: Template | null;
}

/**
 * `<codebude-ide>`. Attributes: `libraries` ("scratch nrw junit", plus opt-in "zeichnen"; or the type of a project that is not Java: "python", "web", "sql", "typst", "p5", "openscad", "pythonscad", "ev3", "calliope", "blockflow", "assembler"), `pass` (percent, for a template in the page), `packages` (Python: names on pypi.org), `file-actions` (which of "create upload rename delete" readers may do; without it all, "none": none), `autorun` (starts by itself), `storage-key`, `lang` ("de", "en"),
 * `theme` ("light", "dark", "auto"), `readonly`, `vim` (Vim key bindings in the editor), `layout` ("page": for an app that fills the window; "player": only Run and what the program shows, with something for `slot="poster"` before the first start), `name` (of an exported project, and the title of the full page).
 * Events: `codebude-ready`, `codebude-change`, `codebude-run`, `codebude-tests` ({ passed, failed, tests: TestResult[] }), `codebude-end` ({ state }), `codebude-compare` (CompareResult), `codebude-comments` ({ comments: Comment[] }: one was written, changed, deleted or done), `codebude-step` ({ step, steps, title }: the reader went to another step of the tutorial, or has hidden it: step 0), `codebude-files` ({ shown }: the user hid or showed the files).
 */
export class CodebudeIde extends HTMLElement {
  /** Opens a project, with the changes that were kept. */
  open(project: Project): void;
  /** The asset library: what readers can copy into their project. The address of a JSON file or of a folder (with "/" at the end) with a library.json, its content, or a list of these. Also the attribute `asset-library`, with spaces between addresses. */
  assetLibrary: string | AssetLibrary | (string | AssetLibrary)[] | null;
  /** Where changes are kept; with `storage-key`, this browser's localStorage. Set it before the element is on the page. */
  storage: Storage | null;
  /** Available only when a school task provides its own relay. */
  classroomNetwork?: import("@code-bude/jaja").RunOptions["classroomNetwork"];
  /** What is different from the opened project, or null. */
  readonly changes: Changes | null;
  readonly files: Files;
  readonly assets: Assets;
  /** Text, or bytes for pictures and other files. */
  setFile(path: string, content: string | Uint8Array): void;
  /** All files the user sees, with what a program has written. */
  readFiles(): Promise<[path: string, bytes: Uint8Array<ArrayBuffer>][]>;
  /** Keeps the changes at once; otherwise this happens a moment after each one. */
  save(): Promise<void>;
  showFile(path: string, line?: number, column?: number): void;
  /** The step of the tutorial that is shown, from 1; 0 if the reader has hidden it at the end, null without a tutorial. */
  get step(): number | null;
  set step(value: number);
  /** Full page only: what is shown beside the code: "stage" or "reference". */
  get view(): "stage" | "reference";
  /** Full page only: what is shown beside the code; "classes" and "objects" are also accepted and open that panel below. */
  set view(value: "stage" | "reference" | "classes" | "objects");
  /** Full page only: what `view` can be for the program as it is; the stage of a website is its page, of SQL its results, of Typst the document. */
  readonly views: ("stage" | "reference")[];
  /** Full page only: opens the reference of the libraries, with this search. */
  showReference(search?: string): void;
  /** Full page only: the code, the pictures beside it, or both. */
  arrangement: "code" | "both" | "visual";
  /** Full page only: what `arrangement` can be: on a phone there is no room for both. */
  readonly arrangements: ("code" | "both" | "visual")[];
  /** Full page only: whether the files are shown beside the editor. */
  showFiles: boolean;
  /** Whether there is a file tree: not with `file-tree="none"`, and for robots and the Calliope only from the second file on. */
  readonly canShowFiles: boolean;
  /** Full page only: the panel below: "problems", "console", "classes" (the class diagram), "objects" (the running program's objects), "debugger" (while paused), "memory" (assembler), or null if it is folded. What the project does not have opens the console. */
  panel: "problems" | "console" | "classes" | "objects" | "debugger" | "memory" | null;
  /** Full page only: what `panel` can be for the program as it is; the debugger comes and goes with pausing. */
  readonly panels: Exclude<CodebudeIde["panel"], "debugger" | null>[];
  /** Does what the button or menu entry of this name does; may ask the user. */
  command(name: Command): Promise<void>;
  /** What only this type of project has, for example sending a program to a Calliope: for a menu. `isWithOutput`: its button is above the output, not beside Run. `isExport`: it saves a file; `menu`: what it is called in a menu. */
  readonly actions: { id: Command; text: string; menu: string; isWithOutput: boolean; isExport: boolean; isEnabled: boolean }[];
  /** Saves the program as one HTML file that runs without Codebude's website, or as a ZIP with it. */
  exportGame(kind?: "html" | "zip"): Promise<{ ok: boolean; errors?: Message[] }>;
  /** Comments on lines, for example a teacher's: the line is marked and the text stands below it. `code` is the text of the line; it finds the line again when others came in before it. */
  comments: Comment[];
  /** Whether comments can be written: with + beside a line, or the command "comment", for the line with the cursor. Then event `codebude-comments` tells them. */
  canComment: boolean;
  /** Whether readers can say that a comment is done: it leaves the code, and `codebude-comments` tells it. */
  canTick: boolean;
  /** Goes to the line of a comment. */
  showComment(comment: Comment): void;
  /** Lines by file; files that are not named have none. */
  setBreakpoints(lines: Record<string, number[]>): void;
  readonly breakpoints: Record<string, number[]>;
  run(): Promise<void>;
  test(): Promise<void>;
  /** Draws with the program as it is, without showing it, and compares with the template; null without one. */
  compare(): Promise<CompareResult | null>;
  /** Another template for the project that is open, or none. */
  compareWith(template: Template | null): void;
  /** What the program draws, as PNG: the picture for a template; null if it draws nothing or has mistakes. */
  drawing(): Promise<Uint8Array | null>;
  stop(): void;
  /** What the stage shows, or what the program has printed, as a small JPEG (data: address); null if there is nothing. */
  picture(width?: number): Promise<string | null>;
  pause(): void;
  resume(step?: Step | null): void;
  readonly state: IdeState;
  /** Where the text cursor is, or null if no text is shown. */
  readonly cursor: { file: string; line: number; text: string } | null;
  /** The running program, or null. */
  readonly session: Session | null;
  /** Address of `web-frame.html`, for pages whose Content-Security-Policy forbids the scripts of websites that are made here. */
  static webFrame: string | null;
}

/** The type of a project that is not Java is kept in `libraries`. */
/** A name, or one for each language. */
export type LibraryName = string | { en?: string; de?: string };
export interface LibraryFile { name: LibraryName; url: string; centerX?: number; centerY?: number; tags?: string[];
  /** Where it is shown in projects without sprites, such as `Animals/Birds`; without it, in a folder for its first tag. */
  folder?: string }
export interface LibraryList<T> { enabled?: boolean; tags?: { key: string; label: LibraryName }[]; library: T[] }
/** `costumes`, `backdrops` and `sprites` are for projects with sprites; for all others, their pictures are pictures like those in `pictures`. Addresses are relative to the JSON file, or to the page. */
export interface AssetLibrary {
  pictures?: LibraryFile[] | LibraryList<LibraryFile>;
  costumes?: LibraryFile[] | LibraryList<LibraryFile>;
  backdrops?: LibraryFile[] | LibraryList<LibraryFile>;
  sounds?: LibraryFile[] | LibraryList<LibraryFile>;
  sprites?: LibrarySprite[] | LibraryList<LibrarySprite>;
  /** Other files, such as tables, scripts and styles. */
  files?: LibraryFile[] | LibraryList<LibraryFile>;
}
export interface LibrarySprite {
  name: LibraryName; costumes: LibraryFile[]; sounds?: LibraryFile[]; tags?: string[]; folder?: string;
  /** The address of its code.scratch, with blocks. It names the costumes and sounds as their files are called. */
  code?: string;
}
export type ProjectType = "java" | "python" | "web" | "sql" | "typst" | "p5" | "openscad" | "pythonscad" | "ev3" | "calliope" | "blockflow" | "assembler";
export function typeOfProject(libraries?: string[] | null): ProjectType;
/** Whether there are unit tests: JUnit, or Python's `test_….py`. */
export function hasTests(files: Files, libraries?: string[] | null): boolean;
/** What the views and the diagram panels are called in a project with these libraries. */
export function viewNames(language: string, libraries?: string[] | null): Record<"stage" | "classes" | "objects" | "reference", string> & { memory?: string };

/** `libraries` is only there if it is not Java. */
export interface FoundProject { files: Files; assets: Record<string, Uint8Array>; libraries?: string[] }
/** Reads a ZIP archive of a project (also from BlueJ or Maven); null if it is none. `type` is preferred if there are several. */
export function readProject(file: Blob, type?: ProjectType | null): Promise<FoundProject | null>;
export function toProject(files: [path: string, bytes: Uint8Array][], type?: ProjectType | null): FoundProject | null;

/** Makes another library available to the attribute `libraries`. */
export function registerLibrary(name: string, load: () => Promise<Library | { default: Library }>): void;

declare global {
  interface HTMLElementTagNameMap { "codebude-ide": CodebudeIde }
}
