// Writes the beginning of a JUnit test for a class: one test for each method, or a game without a window for sprites and stages.
const NOT_FOR_TESTS = /^(main|run|when\w*|toString|hashCode|equals|draw|act)$/;
/** Comments and texts become blanks, so that nothing in them looks like code. */
const mask = text => text.replace(/\/\*[^]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, m => m.replace(/[^\n]/g, " "));
const parameters = text => text.trim() ? text.replace(/@\w+(\([^)]*\))?\s*|\bfinal\s+/g, "").split(/,(?![^<]*>)/).map(p => p.trim().replace(/\s+\w+((\[\])*)$/, "$1").replace(/\.\.\.$/, "[]")) : [];

/** The classes of a project that can be tested: [{ name, file, package, kind: "java" | "sprite" | "stage", constructor, methods }]. */
export function testable(files) {
  const all = new Map();
  for (const [file, source] of Object.entries(files)) {
    if (!file.endsWith(".java") || /@Test\b/.test(source)) continue;
    const text = mask(source), found = /(?:^|[;}\s])((?:(?:public|final|abstract|sealed)\s+)*)class\s+([\p{L}_$][\p{L}\p{N}_$]*)(?:<[^{]*?>)?(?:\s+extends\s+([\w.]+))?[^{;]*\{/u.exec(text);
    if (!found) continue;
    const [, modifiers, name, parent] = found, own = [];
    // only what stands directly in the class
    let depth = 1, body = "";
    for (let i = found.index + found[0].length; i < text.length && depth; i++) {
      if (text[i] === "}") depth--;
      if (depth === 1) body += text[i] === "}" ? ";" : text[i];
      if (text[i] === "{") depth++;
    }
    for (const m of body.matchAll(/(?:^|[;{}])\s*((?:@\w+(?:\([^)]*\))?\s*)*(?:(?:public|protected|private|static|final|abstract|synchronized)\s+)*)(?:<[^>]*>\s*)?([\w.]+(?:<[^()=]*>)?(?:\[\])*)\s+([\p{L}_$][\p{L}\p{N}_$]*)\s*\(([^)]*)\)/gu)) {
      if (!/\b(private|abstract)\b/.test(m[1]) && !NOT_FOR_TESTS.test(m[3]) && !/^(new|return|else|throw|public|protected|private|static|final|abstract|synchronized)$/.test(m[2])) own.push({ name: m[3], type: m[2], isStatic: /\bstatic\b/.test(m[1]), parameters: parameters(m[4]) });
    }
    const constructors = [...body.matchAll(new RegExp(`(?:^|[;{}])\\s*(?:(?:public|protected)\\s+)?${name.replaceAll("$", "\\$")}\\s*\\(([^)]*)\\)`, "gu"))].map(m => parameters(m[1])).sort((a, b) => a.length - b.length);
    all.set(name, { name, file, package: /^\s*package\s+([\w.]+)\s*;/m.exec(text)?.[1] ?? null, parent, isAbstract: /\babstract\b/.test(modifiers), constructor: constructors[0] ?? [], methods: own, source: text });
  }
  for (const c of all.values()) {
    let top = c.parent, steps = 0;
    while (all.has(top) && steps++ < 20) top = all.get(top).parent;
    c.kind = /^(\w+\.)*\w*Sprite$/.test(top ?? "") ? "sprite" : /^(\w+\.)*Stage$/.test(top ?? "") ? "stage" : "java";
    if (c.isAbstract) c.methods = c.methods.filter(m => m.isStatic);
  }
  return [...all.values()].filter(c => c.kind !== "java" ? !c.isAbstract : c.methods.length);
}

const words = {
  en: { expected: "what should come out?", change: "what should be different now? Check it with assertEquals(expected, actual).", open: "This test is not written yet", ran: "runs without an error", key: k => `after a second with the key ${k}`, moves: { RIGHT: "moves to the right", LEFT: "moves to the left", UP: "moves up", DOWN: "moves down" }, game: "a game without a window: it only goes on with runSeconds or runTicks" },
  de: { expected: "was soll herauskommen?", change: "was soll jetzt anders sein? Prüfe es mit assertEquals(erwartet, tatsächlich).", open: "Dieser Test ist noch nicht geschrieben", ran: "läuft ohne Fehler", key: k => `nach einer Sekunde mit der Taste ${k}`, moves: { RIGHT: "geht nach rechts", LEFT: "geht nach links", UP: "geht nach oben", DOWN: "geht nach unten" }, game: "ein Spiel ohne Fenster: Es geht nur mit runSeconds oder runTicks weiter" },
};

/** `{ path, text }`: the test for one of the classes `testable` has found. */
export function testFor(c, language, files = {}) {
  const T = words[language] ?? words.en, isGame = c.kind !== "java", variable = c.name[0].toLowerCase() + c.name.slice(1) === c.name ? "object" : c.name[0].toLowerCase() + c.name.slice(1);
  let needsUtil = false, number = 0;
  const value = type => {
    const plain = type.replace(/<.*>/, "");
    if (plain.endsWith("[]")) return `new ${plain} {}`;
    if (/^(List|Collection|ArrayList|Iterable)$/.test(plain)) return (needsUtil = true, "new ArrayList<>()");
    if (/^(int|short|byte|Integer)$/.test(plain)) return String(++number);
    if (/^(long|Long)$/.test(plain)) return `${++number}L`;
    if (/^(double|Double)$/.test(plain)) return `${++number}.0`;
    if (/^(float|Float)$/.test(plain)) return `${++number}f`;
    return { boolean: "true", Boolean: "true", char: "'a'", Character: "'a'", String: '"abc"' }[plain] ?? "null";
  };
  const values = list => {
    number = 0;
    return list.map(value).join(", ");
  };
  const check = (type, call) => /^(int|short|byte|long)$/.test(type) ? `assertEquals(0, ${call});` : /^(double|float)$/.test(type) ? `assertEquals(0.0, ${call}, 0.001);` : /^(boolean|Boolean)$/.test(type) ? `assertTrue(${call});` : type === "String" ? `assertEquals("", ${call});` : type === "char" ? `assertEquals('a', ${call});` : `assertNotNull(${call});`;
  const tests = [], used = new Set(), test = (name, about, ...lines) => {
    let free = name;
    for (let i = 2; used.has(free); i++) free = name + i;
    used.add(free);
    tests.push(`  @Test\n${about ? `  @DisplayName(${JSON.stringify(about)})\n` : ""}  void ${free}() {\n${lines.map(l => `    ${l}\n`).join("")}  }\n`);
  };
  if (isGame) {
    test("runs", T.ran, "game.runSeconds(2);");
    if (c.kind === "sprite") for (const key of new Set([...c.source.matchAll(/\bKeyCode\.([A-Z_0-9]+)/g)].map(m => m[1]))) {
      const move = { RIGHT: ["getX", ">"], LEFT: ["getX", "<"], UP: ["getY", ">"], DOWN: ["getY", "<"] }[key], name = "key" + key.toLowerCase().split("_").map(x => x[0].toUpperCase() + x.slice(1)).join("");
      if (move) test(name, T.moves[key], `double before = ${variable}.${move[0]}();`, `game.pressKey(KeyCode.${key});`, "game.runSeconds(1);", `assertTrue(${variable}.${move[0]}() ${move[1]} before);`);
      else test(name, T.key(key), `game.pressKey(KeyCode.${key});`, "game.runSeconds(1);", `// TODO: ${T.change}`, `fail(${JSON.stringify(T.open)});`);
    }
  }
  for (const m of c.methods) {
    const call = `${m.isStatic ? c.name : variable}.${m.name}(${values(m.parameters)})`;
    if (m.type === "void") test(m.name, null, `${call};`, `// TODO: ${T.change}`, `fail(${JSON.stringify(T.open)});`);
    else test(m.name, null, `// TODO: ${T.expected}`, check(m.type, call));
  }
  const needsObject = isGame || c.methods.some(m => !m.isStatic), create = needsObject ? `${variable} = new ${c.name}(${values(c.constructor)});` : "";
  // a sprite that asks for a certain stage gets it
  const stage = /\(\s*(\w+)\s*\)\s*(?:this\.)?getStage\(/.exec(c.source)?.[1], hasStage = stage && Object.values(files).some(t => new RegExp(`\\bclass\\s+${stage}\\b`).test(t));
  const setUp = !needsObject ? "" : `  private ${c.name} ${variable};\n${isGame ? `  // ${T.game}\n  private HeadlessGame game;\n` : ""}\n  @BeforeEach\n  void setUp() {\n${isGame ? "    game = new HeadlessGame(480, 360);\n" : ""}    ${create}\n${c.kind === "sprite" ? `    Stage stage = new ${hasStage ? stage : "Stage"}();\n    stage.add(${variable});\n    game.setStage(stage);\n` : c.kind === "stage" ? `    game.setStage(${variable});\n` : ""}  }\n\n`;
  const text = `${c.package ? `package ${c.package};\n\n` : ""}import static org.junit.jupiter.api.Assertions.*;\n\n${needsUtil ? "import java.util.*;\n" : ""}import org.junit.jupiter.api.*;\n${isGame ? "import org.openpatch.scratch.*;\n" : ""}\nclass ${c.name}Test {\n${setUp}${tests.join("\n")}}\n`;
  return { path: `${c.file.slice(0, c.file.lastIndexOf("/") + 1)}${c.name}Test.java`, text };
}

/** The files of a Python project with functions: [{ file, functions: [{ name, parameters }] }]. */
export function testableInPython(files) {
  return Object.entries(files).filter(([p]) => /\.py$/.test(p) && !/(^|\/)(test_[^/]*|[^/]*_test|tests?)\.py$/.test(p)).map(([file, text]) => ({
    file, functions: [...text.matchAll(/^def\s+(\p{L}[\p{L}\p{N}_]*)\s*\(([^)]*)\)/gmu)].map(m => ({ name: m[1], parameters: m[2].split(",").map(p => p.trim()).filter(p => p && !/[=*/]/.test(p)).map(p => p.split(":")[0].trim()) })),
  })).filter(f => f.functions.length);
}
/** `{ path, text }`: tests as pytest finds them, one for each function. */
export function pythonTestFor({ file, functions }, language) {
  const T = words[language] ?? words.en, folder = file.slice(0, file.lastIndexOf("/") + 1), module = file.slice(0, -3).replaceAll("/", ".");
  const tests = functions.map(f => `def test_${f.name}():\n    # TODO: ${T.expected}\n    assert ${f.name}(${f.parameters.map((_, i) => i + 1).join(", ")}) == 0\n`);
  return { path: `${folder}test_${file.slice(folder.length)}`, text: `from ${module} import ${functions.map(f => f.name).join(", ")}\n\n\n${tests.join("\n\n")}` };
}

// ---- tasks to start from, for teachers
const task = (id, name, about, libraries, { files, text, solution }) => ({ id, name, about, libraries, make: language => {
  const pick = x => typeof x === "string" ? x : x[language] ?? x.en;
  const all = Object.fromEntries(Object.entries(files).map(([p, t]) => [p, pick(t)])), test = Object.keys(all).find(p => p.endsWith("Test.java") || p.startsWith("test_")), [file, change] = solution;
  return { files: all, assets: {}, libraries, text: pick(text), roles: { [test]: "hidden" }, solution: { files: { [file]: change(all[file]) }, assets: {} } };
} });
export const testTasks = [
  task("java", { en: "Java with unit tests", de: "Java mit Unit-Tests" }, { en: "A class to complete, checked by hidden tests", de: "Eine Klasse zum Ergänzen, geprüft von versteckten Tests" }, ["junit"], {
    text: { en: "Complete the class `Account`:\n\n- `deposit` adds the amount to the balance.\n- `withdraw` pays out only what is there. It returns whether it did.\n\n`Main` is for trying it out.", de: "Ergänze die Klasse `Account`:\n\n- `deposit` erhöht den Kontostand um den Betrag.\n- `withdraw` zahlt nur aus, was da ist, und gibt zurück, ob es geklappt hat.\n\nIn `Main` kannst du es ausprobieren." },
    files: {
      "Main.java": "public class Main {\n  public static void main(String[] args) {\n    Account account = new Account();\n    account.deposit(50);\n    System.out.println(account.withdraw(80));\n    System.out.println(account.getBalance());\n  }\n}\n",
      "Account.java": "public class Account {\n  private int balance = 0;\n\n  public int getBalance() {\n    return balance;\n  }\n\n  public void deposit(int amount) {\n    // TODO\n  }\n\n  public boolean withdraw(int amount) {\n    // TODO\n    return false;\n  }\n}\n",
      "AccountTest.java": Object.fromEntries([["en", ["deposit adds the amount", "withdraw takes money", "withdraw refuses what is not there"]], ["de", ["deposit erhöht den Kontostand", "withdraw zahlt aus", "withdraw verweigert, was nicht da ist"]]].map(([l, [a, b, c]]) => [l, `import static org.junit.jupiter.api.Assertions.*;\n\nimport org.junit.jupiter.api.*;\n\nclass AccountTest {\n  private Account account;\n\n  @BeforeEach\n  void setUp() {\n    account = new Account();\n    account.deposit(50);\n  }\n\n  @Test\n  @DisplayName("${a}")\n  void deposit() {\n    account.deposit(20);\n    assertEquals(70, account.getBalance());\n  }\n\n  @Test\n  @DisplayName("${b}")\n  void withdraw() {\n    assertTrue(account.withdraw(30));\n    assertEquals(20, account.getBalance());\n  }\n\n  @Test\n  @DisplayName("${c}")\n  void tooMuch() {\n    assertFalse(account.withdraw(80));\n    assertEquals(50, account.getBalance());\n  }\n}\n`])),
    },
    solution: ["Account.java", start => start.replace(/  public void deposit[^]*(?=\}\n$)/, "  public void deposit(int amount) {\n    balance += amount;\n  }\n\n  public boolean withdraw(int amount) {\n    if (amount > balance) return false;\n    balance -= amount;\n    return true;\n  }\n")],
  }),
  task("python", { en: "Python with unit tests", de: "Python mit Unit-Tests" }, { en: "Functions to complete, checked by hidden tests", de: "Funktionen zum Ergänzen, geprüft von versteckten Tests" }, ["python"], {
    text: { en: "Complete the functions in `numbers_tools.py`:\n\n- `mean(numbers)` returns the mean, and 0 for an empty list.\n- `count_even(numbers)` returns how many of the numbers are even.\n\n`main.py` is for trying them out.", de: "Ergänze die Funktionen in `numbers_tools.py`:\n\n- `mean(numbers)` gibt den Durchschnitt zurück, bei einer leeren Liste 0.\n- `count_even(numbers)` gibt zurück, wie viele der Zahlen gerade sind.\n\n`main.py` ist zum Ausprobieren da." },
    files: {
      "main.py": "from numbers_tools import count_even, mean\n\nnumbers = [3, 8, 4, 1]\nprint(\"Mean:\", mean(numbers))\nprint(\"Even:\", count_even(numbers))\n",
      "numbers_tools.py": "def mean(numbers):\n    # TODO\n    return 0\n\n\ndef count_even(numbers):\n    # TODO\n    return 0\n",
      "test_numbers_tools.py": "from numbers_tools import count_even, mean\n\n\ndef test_mean():\n    assert mean([3, 8, 4, 1]) == 4\n\n\ndef test_mean_of_an_empty_list():\n    assert mean([]) == 0\n\n\ndef test_count_even():\n    assert count_even([3, 8, 4, 1]) == 2\n    assert count_even([1, 3]) == 0\n",
    },
    solution: ["numbers_tools.py", start => start.replace(/^[^]*$/, "def mean(numbers):\n    if not numbers:\n        return 0\n    return sum(numbers) / len(numbers)\n\n\ndef count_even(numbers):\n    return len([n for n in numbers if n % 2 == 0])\n")],
  }),
  task("scratch", { en: "Scratch with unit tests", de: "Scratch mit Unit-Tests" }, { en: "A sprite to complete; the tests press keys in a game without a window", de: "Eine Figur zum Ergänzen; die Tests drücken Tasten in einem Spiel ohne Fenster" }, ["scratch", "junit"], {
    text: { en: "The bunny is to move:\n\n- With the right arrow key it goes to the right, with the left one to the left.\n- It stays on the stage.\n\nComplete `run` in `Bunny`.", de: "Der Hase soll sich bewegen:\n\n- Mit der Pfeiltaste nach rechts geht er nach rechts, mit der nach links nach links.\n- Er bleibt auf der Bühne.\n\nErgänze `run` in `Bunny`." },
    files: {
      "Main.java": "import org.openpatch.scratch.*;\n\npublic class Main {\n  public static void main(String[] args) {\n    Window window = new Window(480, 360);\n    window.setStage(new Meadow());\n  }\n}\n",
      "Meadow.java": "import org.openpatch.scratch.*;\n\npublic class Meadow extends Stage {\n  public Meadow() {\n    this.addBackdrop(\"background\");\n    Bunny bunny = new Bunny();\n    this.add(bunny);\n  }\n}\n",
      "Bunny.java": "import org.openpatch.scratch.*;\n\npublic class Bunny extends Sprite {\n  public Bunny() {\n    this.addCostume(\"bunny1_stand\");\n    this.setSize(50);\n  }\n\n  public void run() {\n    // TODO\n  }\n}\n",
      "BunnyTest.java": Object.fromEntries([["en", ["the right key moves it to the right", "the left key moves it to the left", "without a key it stays", "it stays on the stage"]], ["de", ["Pfeil rechts: geht nach rechts", "Pfeil links: geht nach links", "ohne Taste bleibt er stehen", "er bleibt auf der Bühne"]]].map(([l, [a, b, c, d]]) => [l, `import static org.junit.jupiter.api.Assertions.*;\n\nimport org.junit.jupiter.api.*;\nimport org.openpatch.scratch.*;\n\nclass BunnyTest {\n  private Bunny bunny;\n  private HeadlessGame game;\n\n  @BeforeEach\n  void setUp() {\n    game = new HeadlessGame(480, 360);\n    bunny = new Bunny();\n    Stage stage = new Stage();\n    stage.add(bunny);\n    game.setStage(stage);\n  }\n\n  @Test\n  @DisplayName("${a}")\n  void right() {\n    game.pressKey(KeyCode.RIGHT);\n    game.runTicks(20);\n    assertTrue(bunny.getX() > 0);\n  }\n\n  @Test\n  @DisplayName("${b}")\n  void left() {\n    game.pressKey(KeyCode.LEFT);\n    game.runTicks(20);\n    assertTrue(bunny.getX() < 0);\n  }\n\n  @Test\n  @DisplayName("${c}")\n  void stays() {\n    game.runTicks(20);\n    assertEquals(0, bunny.getX(), 0.001);\n  }\n\n  @Test\n  @DisplayName("${d}")\n  void edge() {\n    game.pressKey(KeyCode.RIGHT);\n    game.runSeconds(20);\n    assertTrue(bunny.getX() > 0 && bunny.getX() <= 240);\n  }\n}\n`])),
    },
    solution: ["Bunny.java", start => start.replace(/  public void run[^]*(?=\}\n$)/, "  public void run() {\n    if (this.isKeyPressed(KeyCode.RIGHT) && this.getX() < 200) {\n      this.changeX(3);\n    }\n    if (this.isKeyPressed(KeyCode.LEFT) && this.getX() > -200) {\n      this.changeX(-3);\n    }\n  }\n")],
  }),
];
