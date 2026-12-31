/** Paths ("Main.java", "zoo/Dog.java") to Java source. */
export type Files = Record<string, string>;

export interface Message {
  error: boolean;
  /** javac's name for the message, for example "compiler.err.cant.resolve.location" */
  code: string;
  file: string;
  line: number;
  column: number;
  text: string;
  /** Imports that may be missing, for example "import java.util.List;" */
  imports: string[];
}

export interface TestClass {
  name: string;
  file: string;
  tests: string[];
  beforeEach: string[];
  afterEach: string[];
  beforeAll: string[];
  afterAll: string[];
  /** What @DisplayName says, by method. */
  names: Record<string, string>;
}

/** A block as in Scratch, and the Java that does the same. */
export interface Block { category: string; block: string; code: string; in?: string; about?: string; de?: string }

/** A class as a class diagram shows it. Types are written as in the source. */
export interface ClassInfo {
  /** The full name; "$" separates a class inside another one. */
  name: string;
  simpleName: string;
  kind: "class" | "interface" | "enum" | "record" | "annotation";
  abstract: boolean;
  file: string;
  line: number;
  superclass: string | null;
  interfaces: string[];
  /** of an enum */
  constants: string[];
  attributes: { name: string; type: string; visibility: "+" | "-" | "#" | "~"; static: boolean; line: number }[];
  /** A constructor has the type null. */
  methods: { name: string; type: string | null; visibility: "+" | "-" | "#" | "~"; static: boolean; abstract: boolean; line: number; parameters: { name: string; type: string }[] }[];
}

/** What can stand at a position of a program. */
export interface Completion {
  /** The type before the dot; null if there is none. */
  on: string | null;
  /** Before the dot is the name of a class. */
  static: boolean;
  /** "override": a method that the class around the position can replace. */
  items: { name: string; kind: "method" | "field" | "constant" | "variable" | "class" | "override"; type: string | null; owner: string; static: boolean; params: { name: string; type: string }[] | null }[];
}

/** What a name in a program is; `file`, `line` and `column` if it is declared in a source file. */
export interface Description {
  name: string;
  kind: "method" | "constructor" | "field" | "variable" | "class";
  type: string | null;
  owner: string;
  static: boolean;
  params: { name: string; type: string }[] | null;
  /** where the name starts */
  from: number;
  file?: string;
  line?: number;
  column?: number;
}

/** A method of a library. A constructor has the type null. */
export interface ReferenceEntry { class: string; name: string; static?: boolean; type: string | null; params: { name: string; type: string }[]; about?: string; de?: string; block?: string; url?: string }

/** An object of one of the program's classes. */
export interface ObjectInfo {
  /** Stays the same for the same object. */
  id: number;
  className: string;
  /** A variable that refers to it. */
  name: string | null;
  values: { name: string; type: string | null; text: string }[];
  /** What a library tells about its part of the object, for example where a sprite is. */
  inherited: { name: string; text: string }[];
  references: { name: string; target: number }[];
}

export interface Program {
  files: Files;
  /** False: there are errors in `messages`. */
  ok: boolean;
  messages: Message[];
  /** Names of the classes with a main method. */
  mains: string[];
  tests: TestClass[];
  /** Also there if the program has errors, except for syntax errors: then null. */
  classes: ClassInfo[] | null;
  /** Milliseconds the compiler took. */
  ms: number;
}

/** A package with Java classes. It is loaded when a program mentions one of its Java packages for the first time. */
export interface Library {
  name: string;
  /** JSON: `packages`, `excluded` (exact class names outside learner code), `entries` (classes to compile although no program names them), `services`, `classes`, `staticImports`, `resources`. */
  manifest: URL | string;
  /** JSON: paths to Java source. */
  sources: URL | string;
  /** All files of the library in a row; the manifest says where each one is. */
  resources?: URL | string;
  /** JSON: `Block[]`, for a palette. */
  blocks?: URL | string;
  /** JSON with `ReferenceEntry[]` */
  reference?: URL | string;
  /** JavaScript that exports `create` and imports nothing, for programs that are exported. */
  part?: URL | string;
  /** Whether this compiled program needs the library's browser code in an export. */
  needsPart?(js: string): boolean;
  /** The library's part in the browser, made for each program that uses it. */
  create?(session: Session): LibraryPart;
}

export interface LibraryPart {
  /** Bodies of the library's native methods: "package.Class.method" to a function. */
  natives?: Record<string, (...args: any[]) => unknown>;
  /** Before the program starts, with its JavaScript module. */
  begin?(module: any): void;
  /** While this is true, `frame` is called for every picture, and the program goes on after main has ended. */
  readonly active?: boolean;
  frame?(now: number): void;
  /** Objects of the library that lead to objects of the program. */
  roots?(): Iterable<object>;
  /** Names and texts worth showing of the library's part of an object. */
  describe?(object: any): [name: string, text: string][];
  /** The program continues after a breakpoint. */
  resumed?(): void;
  /** The program's window fills the screen now, or not any more. */
  fullScreen?(on: boolean): void;
  toggleDebug?(): void;
  /** The program has ended. */
  end?(): void;
  /** The page does not show the program any more. */
  dispose?(): void;
}

export interface StackEntry { name: string; file: string; line: number }

export interface Variable {
  name: string;
  /** The value as text. */
  text: string;
  /** Changes a number; null for other values. */
  set: ((text: string) => void) | null;
}

export interface RunError {
  message: string;
  /** Set if the program used a part of Java's library that Jaja does not have. */
  missing: string | null;
  stack: StackEntry[];
}

export type EndState = "finished" | "error" | "stopped";
export type Step = "over" | "into" | "out";

export interface RunOptions {
  /** Initial values for System.getProperty. */
  properties?: Record<string, string>;
  /** Exchange virtual socket events with an authenticated classroom task. */
  classroomNetwork?: (body: object, options?: RequestInit) => Promise<{ run?: string; events?: object[] }>;
  /** Synchronous text clipboard, typically backed by paste events. */
  clipboard?: { read(): string | undefined; write(text: string): void };
  /** The class to start; without it, the first one with a main method. */
  main?: string;
  /** Runs the JUnit tests instead of a main method. */
  tests?: boolean;
  /** Files the program can read: paths to addresses or contents. */
  assets?: Record<string, string | URL | Blob | Uint8Array>;
  /** The program's folder: files are looked up there first. */
  folder?: string;
  /** Where files that the program writes are kept: a Map, or `StoredFiles`. */
  files?: Map<string, Int8Array>;
  breakpoints?: Record<string, Iterable<number>>;
  /** Answers System.in. Without it, the browser's prompt asks. */
  /**
   * The program wants a line of input and waits for it: call `answer` with the line, or with null if there is no more.
   * Without this, and where a program cannot wait (inside lambdas that Java's library calls), `readLine` is asked.
   */
  askLine?: (answer: (line: string | null) => void) => void;
  readLine?: () => string | null;
  onOutput?(text: string, kind: "out" | "err"): void;
  /** The program may use these parts of Java, which Jaja does not have. */
  onMissing?(names: string[]): void;
  /** The program has opened a window: show this element. */
  onScreen?(element: HTMLElement, size: { width: number; height: number }): void;
  /** The program asks for full screen, or to leave it. Browsers allow it only shortly after a click or key. Answer with `session.fullScreen`. */
  onFullScreen?(on: boolean): void;
  /** About once a second for programs with a stage. */
  onFrames?(perSecond: number): void;
  onPause?(stack: StackEntry[]): void;
  onResume?(step: Step | null): void;
  /** `test` is null if a method around the tests failed. */
  onTest?(result: { suite: string; test: string | null; ok: boolean; error?: RunError }): void;
  onTests?(result: { passed: number; failed: number }): void;
  onEnd?(state: EndState, error?: RunError): void;
}

/** A running program. */
export class Session {
  readonly program: Program;
  readonly state: "starting" | "running" | EndState;
  readonly active: boolean;
  readonly paused: boolean;
  /** The calls of the paused thread, the current one first. */
  readonly stack: StackEntry[];
  /** Variables of a call in `stack`. */
  variables(call?: number): Variable[];
  /** The objects that the program can reach now, at most `max` of each class (60). Works while it runs. */
  objects(options?: { max?: number }): { objects: ObjectInfo[]; more: boolean };
  /** Stops at the next statement. */
  pause(): void;
  /** Continues; with a step, until that is done. */
  resume(step?: Step | null): void;
  /** Lines without a statement stand for the next one; returns the lines used. */
  setBreakpoints(lines: Record<string, Iterable<number>>): Record<string, number[]>;
  stop(): void;
  /** Tells the program whether its window fills the screen now. */
  set fullScreen(on: boolean);
  /** Switches the debug mode of the program's window (hitboxes, positions …), if it has one. */
  toggleDebug(): void;
  /** Stops, and frees the screen. */
  dispose(): void;

  // for libraries
  /** What the program's JavaScript finds as its host: `resources`, `images`, `files`. */
  readonly host: any;
  /** The program's JavaScript module, and its text. */
  readonly module: any;
  readonly js: string;
  show(element: HTMLElement, size: { width: number; height: number }): void;
  framesPerSecond(n: number): void;
  /** Hands the program's wish to `onFullScreen`. */
  askFullScreen(on: boolean): void;
  /** Continues a coroutine for some milliseconds; true: it is done. */
  advance(task: { name: string; gen: Generator; frames: unknown[]; wake: number }, ms?: number): boolean;
}

/** The compiler with a set of libraries. One is enough for a whole page. */
export class Jaja {
  constructor(options?: { libraries?: Library[] });
  /** Fulfilled when the compiler is loaded. */
  readonly ready: Promise<void>;
  /** Errors are in the result. The same files again give the same result at once. */
  compile(files: Files): Promise<Program>;
  /** The pictures, sounds and other files that come with the libraries this source uses. */
  resourcesFor(files: Files): { path: string; library: string }[];
  /** All places of the name at this position. "library": it does not belong to the program; "errors": the program has to be correct first. */
  usages(files: Files, file: string, position: number): Promise<{ name: string; kind: "class" | "method" | "field" | "variable"; places: Record<string, number[]> } | { problem: "library" | "errors" } | null>;
  /** The bytes of a file that comes with a library, or null. */
  resource(path: string): Promise<Uint8Array | null>;
  /** What can stand at a position of a file. The program may have errors. */
  complete(files: Files, file: string, position: number): Promise<Completion | null>;
  /** What the name at a position is, and where it is declared. */
  describe(files: Files, file: string, position: number): Promise<Description | null>;
  /** Classes that a program can import. */
  readonly classes: { name: string; path: string }[];
  /** What the libraries offer, with descriptions. */
  reference(): Promise<ReferenceEntry[]>;
  /** Everything a compiled program needs to run without the compiler. */
  pack(program: Program, options?: { assets?: Record<string, string | URL | Uint8Array>; folder?: string; main?: string }): Promise<object>;
  /** Starts a compiled program. */
  run(program: Program, options?: RunOptions): Promise<Session>;
  close(): void;
}

/** Files that programs write, kept in the browser's localStorage under a prefix. */
export class StoredFiles extends Map<string, Int8Array> {
  constructor(prefix: string);
}

export function findMains(files: Files): string[];
export function findTests(files: Files): TestClass[];
