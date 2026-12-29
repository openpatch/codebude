// node playground/stage-code-test.mjs: what the stage designer reads from Java and how it changes it.
import assert from "node:assert/strict";
import * as S from "../packages/ide/src/stage-code.js";

let files;
const read = () => S.readStage(files, "MyStage"), at = f => [f.x.value, f.y.value], names = () => read().figures.map(f => f.name ?? f.type);
/** Applies a change and returns the stage's constructor and fields, without indentation. */
const apply = changes => {
  assert.ok(changes, "refused");
  files[changes[0].path] = S.changed(files[changes[0].path], changes);
  return files["MyStage.java"];
};
const stage = body => { files = { "MyStage.java": `import org.openpatch.scratch.*;\n\npublic class MyStage extends Stage {\n${body}\n}\n`, "Cat.java": 'public class Cat extends Sprite {\n  public Cat() {\n    this.addCostume("cat", "images/cat.png");\n    this.setSize(50);\n    this.setup();\n  }\n  private void setup() { this.setDirection(180); }\n}', "Coin.java": 'class Coin extends Item {\n  Coin(double x, double y) {\n    super("coin", 3);\n    this.setPosition(x, y);\n  }\n}\nclass Item extends Sprite {\n  Item(String n, int k) { super(n, "images/coin.png"); }\n}', "Main.java": "class Main { public static void main(String[] a) { Window w = new Window(800, 600); } }" }; return read(); };
let count = 0;
const check = (name, job) => { job(); count++; console.log("ok      " + name); };

check("fields, inherited looks, the window's size", () => {
  const s = stage('  private Cat cat = new Cat();\n\n  public MyStage() {\n    this.addBackdrop("sky", "images/sky.png");\n    this.setColor(1, 2, 3);\n    this.cat.setPosition(-10, 20.5); // here\n    this.add(this.cat);\n  }');
  assert.deepEqual([s.width, s.height, s.color, s.backdrop.path], [800, 600, "rgb(1 2 3)", "images/sky.png"]);
  const [cat] = s.figures;
  assert.deepEqual([at(cat), cat.size.value, cat.direction.value, cat.costumes[0].path], [[-10, 20.5], 50, 180, "images/cat.png"]);
  assert.match(apply(S.change(s, cat, "position", [7, -8])), /setPosition\(7, -8\); \/\/ here\n/);
  assert.match(apply(S.change(read(), read().figures[0], "size", 75)), /here\n    this\.cat\.setSize\(75\);\n    this\.add/);
  assert.match(apply(S.change(read(), read().figures[0], "size", 80)), /setSize\(80\)/);
  assert.equal(files["MyStage.java"].match(/setSize/g).length, 1);
});
check("variables of the constructor and figures without a name", () => {
  const s = stage('  public MyStage() {\n    Cat weit = new Cat();\n    this.add(weit);\n    this.add(new Cat());\n    add(new Coin(100, -50));\n    Sprite bunny = new Sprite();\n    bunny.addCostume("bunny1_stand");\n    this.add(bunny);\n  }');
  assert.deepEqual(names(), ["weit", "Cat", "Coin", "bunny"]);
  assert.deepEqual(at(s.figures[2]), [100, -50]);
  assert.equal(s.figures[3].costumes[0].path, "bunny1_stand");
  assert.match(apply(S.change(s, s.figures[2], "position", [1, 2])), /add\(new Coin\(1, 2\)\);/);
  assert.match(apply(S.change(read(), read().figures[1], "position", [5, 6])), /    Cat cat = new Cat\(\);\n    cat\.setPosition\(5, 6\);\n    this\.add\(cat\);\n/);
  assert.match(apply(S.change(read(), read().figures[0], "position", [3, 4])), /new Cat\(\);\n    weit\.setPosition\(3, 4\);\n    this\.add\(weit\);/);
  assert.match(apply(S.add(read(), "Cat", 9, 9)), /this\.add\(bunny\);\n    Cat cat2 = new Cat\(\);\n    cat2\.setPosition\(9, 9\);\n    this\.add\(cat2\);\n  \}/);
  assert.doesNotMatch(apply(S.remove(read(), read().figures[0])), /weit/);
  assert.deepEqual(names(), ["cat", "Coin", "bunny", "cat2"]);
  apply(S.reorder(read(), read().figures[0], true));
  assert.deepEqual(names(), ["Coin", "bunny", "cat2", "cat"]);
  apply(S.reorder(read(), read().figures[2], false));
  assert.deepEqual(names(), ["cat2", "Coin", "bunny", "cat"]);
  assert.deepEqual(at(read().figures[0]), [9, 9]);
});
check("what the program computes stays", () => {
  const s = stage('  private Cat a = new Cat(), b;\n  private Cat c;\n  private Cat d = new Cat();\n  private int n = 3;\n  public MyStage() {\n    c = new Cat();\n    c.setPosition(n * 2, 0);\n    add(c);\n    add(d);\n    for (int i = 0; i < 3; i++) {\n      d.setX(i);\n      this.add(new Cat());\n    }\n    /* add(new Cat()); */\n  }\n  public void run() { d.move(1); String s = "add(new Cat());"; }');
  assert.deepEqual(names(), ["c", "d"]);
  assert.equal(S.change(s, s.figures[0], "position", [1, 1]), null);
  assert.equal(S.change(s, s.figures[1], "position", [1, 1]), null);
  assert.equal(S.remove(s, s.figures[1]), null, "run() uses it");
  assert.ok(S.change(s, s.figures[0], "size", 10));
});
check("a stage with nothing in it", () => {
  stage("");
  assert.match(apply(S.add(read(), "Cat", 0, 0)), /\{\n  private Cat cat = new Cat\(\);\n\n  public MyStage\(\) \{\n    this\.add\(this\.cat\);\n  \}\n/);
  apply(S.add(read(), "Cat", 10, 0));
  assert.deepEqual(names(), ["cat", "cat2"]);
  apply(S.addBackdrop(read(), "images/a b.png"));
  assert.match(files["MyStage.java"], /MyStage\(\) \{\n    this\.addBackdrop\("a b", "images\/a b\.png"\);\n    this\.add/);
  stage("  public MyStage() {}");
  assert.match(apply(S.add(read(), "Cat", 1, 0)), /  private Cat cat = new Cat\(\);\n\n  public MyStage\(\) \{\n    this\.cat\.setPosition\(1, 0\);\n    this\.add\(this\.cat\);\n  \}/);
  stage("  int n = 1;\n  public void run() {\n  }");
  apply(S.add(read(), "Cat", 1, 0));
  assert.deepEqual(names(), ["cat"]);
});
check("texts, and classes from pictures", () => {
  const s = stage('  public MyStage() {\n    Text t = new Text("Hi", 5, 6, 100);\n    add(t);\n    Pen p = new Pen();\n    add(p);\n  }');
  assert.deepEqual([names(), s.figures[0].text, at(s.figures[0])], [["t"], "Hi", [5, 6]]);
  assert.match(apply(S.change(s, s.figures[0], "position", [0, 1])), /new Text\("Hi", 0, 1, 100\)/);
  const made = S.newFigure(files, read(), "images/cat.png");
  assert.equal(made.name, "Cat2");
  assert.match(made.text, /class Cat2 extends Sprite \{\n  public Cat2\(\) \{\n    this\.addCostume\("cat", "images\/cat\.png"\);/);
  assert.deepEqual(S.spritesOf(files).map(f => [f.name, f.costume?.path, f.params?.map(p => p.kind).join()]), [["Cat", "images/cat.png", ""], ["Coin", "images/coin.png", "number,number"], ["Item", "images/coin.png", "text,number"]]);
});
check("copies keep what was said to a figure", () => {
  let s = stage('  private Cat cat = new Cat();\n\n  public MyStage() {\n    this.cat.setPosition(10, 20);\n    this.cat.setSize(30);\n    this.add(this.cat);\n    this.add(new Coin(100, -50));\n  }');
  assert.match(apply(S.copy(s, s.figures[0])), /private Cat cat2 = new Cat\(\);[^]*this\.add\(new Coin\(100, -50\)\);\n    this\.cat2\.setSize\(30\);\n    this\.cat2\.setPosition\(30, 0\);\n    this\.add\(this\.cat2\);\n  \}/);
  assert.match(apply(S.copy(read(), read().figures[1])), /    Coin coin = new Coin\(120, -70\);\n    this\.add\(coin\);/);
  assert.deepEqual(read().figures.map(f => [f.name, ...at(f), f.size.value]), [["cat", 10, 20, 30], [null, 100, -50, 100], ["cat2", 30, 0, 30], ["coin", 120, -70, 100]]);
  s = stage('  public MyStage() {\n    int n = 4;\n    Cat a = new Cat();\n    a.setX(n * 2);\n    a.setSize(9);\n    add(a);\n  }');
  assert.match(apply(S.copy(s, s.figures[0])), /add\(a\);\n    Cat cat = new Cat\(\);\n    cat\.setX\(n \* 2\);\n    cat\.setSize\(9\);\n    this\.add\(cat\);/);
});
check("values for the constructor, hiding and showing", () => {
  stage('  public MyStage() {\n  }');
  assert.match(apply(S.add(read(), "Coin", 7, 8, ["7", "8"], true)), /private Coin coin = new Coin\(7, 8\);[^]*\{\n    this\.add\(this\.coin\);/);
  assert.match(apply(S.setVisible(read(), read().figures[0], false)), /    this\.coin\.hide\(\);\n    this\.add/);
  assert.equal(read().figures[0].visible, false);
  assert.match(apply(S.setVisible(read(), read().figures[0], true)), /this\.coin\.show\(\);/);
  assert.doesNotMatch(files["MyStage.java"], /hide/);
});
check("several backdrops: adding, choosing, removing", () => {
  stage('  public MyStage() {\n    this.add(new Cat());\n  }');
  apply(S.addBackdrop(read(), "background"));
  assert.match(apply(S.addBackdrop(read(), "images/sky.png")), /    this\.addBackdrop\("background"\);\n    this\.addBackdrop\("sky", "images\/sky\.png"\);\n    this\.switchBackdrop\("sky"\);\n    this\.add/);
  apply(S.addBackdrop(read(), "more/sky.png"));
  assert.deepEqual([read().backdrops.map(b => b.name), read().backdrop.name], [["background", "sky", "sky2"], "sky2"]);
  apply(S.pickBackdrop(read(), read().backdrops[0]));
  assert.equal(read().backdrop.name, "background");
  const same = read();
  assert.deepEqual(S.pickBackdrop(same, same.backdrops[0]), []);
  files["Cat.java"] = files["Cat.java"].replace("{\n", '{\n  void go() { getStage().switchBackdrop("sky"); } // switchBackdrop("sky2")\n');
  assert.equal(S.removeBackdrop(read(), read().backdrops[1]), null);
  apply(S.removeBackdrop(read(), read().backdrops[2]));
  apply(S.removeBackdrop(read(), read().backdrops[0]));
  assert.deepEqual([read().backdrops.map(b => b.name), files["MyStage.java"].match(/switchBackdrop/)], [["sky"], null]);
});
check("animations of a picture: reading, changing, adding", () => {
  files["Hero.java"] = 'import org.openpatch.scratch.*;\n\npublic class Hero extends Sprite {\n  public Hero() {\n    super();\n    this.addAnimation("walk", "hero.png", 16, 16, 0, 1, 2); // to the right\n    addAnimation("files", "walk%d.png", 1, 4);\n    this.addAnimation("other", "else.png", 16, 16, 0);\n    this.setSize(200);\n  }\n}\n';
  const owner = name => S.animationsOf(files, "hero.png").find(o => o.name === name), hero = () => owner("Hero"), of = o => o.animations.map(a => [a.name, a.width, a.height, ...a.frames].join(" "));
  assert.deepEqual([of(hero()), hero().isUsing, owner("Cat").isUsing, hero().seconds], [["walk 16 16 0 1 2"], true, false, null]);
  const more = { name: "walk", picture: "hero.png", width: 8, height: 16, frames: [3, 4], seconds: 0.1 };
  assert.match((apply(S.writeAnimation(hero(), hero().animations[0], more)), files["Hero.java"]), /    this\.addAnimation\("walk", "hero\.png", 8, 16, 3, 4\); \/\/ to the right\n    this\.setAnimationInterval\(0\.1\);\n    addAnimation\("files"/);
  assert.match((apply(S.writeAnimation(hero(), null, { ...more, name: "jump", seconds: 0.2 })), files["Hero.java"]), /setAnimationInterval\(0\.2\);[^]*16, 16, 0\);\n    this\.addAnimation\("jump", "hero\.png", 8, 16, 3, 4\);\n    this\.setSize/);
  assert.deepEqual([of(hero()), hero().seconds], [["walk 8 16 3 4", "jump 8 16 3 4"], 0.2]);
  files["Bare.java"] = "public class Bare extends Sprite {\n}\n";
  assert.match((apply(S.writeAnimation(owner("Bare"), null, more)), files["Bare.java"]), /\{\n  public Bare\(\) \{\n    this\.addAnimation\([^\n]*\n    this\.setAnimationInterval\(0\.1\);\n  \}\n\}/);
});
console.log(count + " fine");
