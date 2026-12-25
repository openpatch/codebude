import type { Message } from "@openpatch/jaja";
import type { Files, Library, Session, Step } from "@openpatch/jaja";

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

export type Command = "new" | "new-picture" | "new-sound" | "new-map" | "insert-picture" | "insert-sound" | "rename-symbol" | "upload" | "rename" | "remove" | "open" | "export" | "export-html" | "export-web" | "reset" | "full" | "stage-full" | "undo" | "redo" | "find";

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
}

/**
 * `<jaja-ide>`. Attributes: `libraries` ("scratch nrw junit"), `storage-key`, `lang` ("de", "en"),
 * `theme` ("light", "dark", "auto"), `readonly`, `layout` ("page": for an app that fills the window), `name` (of an exported project, and the title of the full page).
 * Events: `jaja-ready`, `jaja-change`, `jaja-run`, `jaja-tests` ({ passed, failed, tests: TestResult[] }), `jaja-end` ({ state }).
 */
export class JajaIde extends HTMLElement {
  /** Opens a project, with the changes that were kept. */
  open(project: Project): void;
  /** Where changes are kept; with `storage-key`, this browser's localStorage. Set it before the element is on the page. */
  storage: Storage | null;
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
  /** Full page only: what is shown beside the code. */
  view: "stage" | "designer" | "classes" | "objects" | "reference";
  /** Full page only: what `view` can be for the program as it is; stage, designer and reference are only there for Scratch. */
  readonly views: JajaIde["view"][];
  /** Full page only: opens the reference of the libraries, with this search. */
  showReference(search?: string): void;
  /** Full page only: the code, the pictures beside it, or both. */
  arrangement: "code" | "both" | "visual";
  /** Full page only: the panel below, or null if it is folded. */
  panel: "problems" | "console" | "debugger" | null;
  /** Does what the button or menu entry of this name does; may ask the user. */
  command(name: Command): Promise<void>;
  /** Saves the program as one HTML file that runs without Jaja's website, or as a ZIP with it. */
  exportGame(kind?: "html" | "zip"): Promise<{ ok: boolean; errors?: Message[] }>;
  /** Lines by file; files that are not named have none. */
  setBreakpoints(lines: Record<string, number[]>): void;
  readonly breakpoints: Record<string, number[]>;
  run(): Promise<void>;
  test(): Promise<void>;
  stop(): void;
  pause(): void;
  resume(step?: Step | null): void;
  readonly state: IdeState;
  /** Where the text cursor is, or null if no text is shown. */
  readonly cursor: { file: string; line: number; text: string } | null;
  /** The running program, or null. */
  readonly session: Session | null;
}

/** Reads a ZIP archive of a project (also from BlueJ or Maven); null if it is none. */
export function readProject(file: Blob): Promise<{ files: Files; assets: Record<string, Uint8Array> } | null>;

/** Makes another library available to the attribute `libraries`. */
export function registerLibrary(name: string, load: () => Promise<Library | { default: Library }>): void;

declare global {
  interface HTMLElementTagNameMap { "jaja-ide": JajaIde }
}
