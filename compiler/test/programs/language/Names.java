import java.util.ArrayList;
class Map { int width = 3; int get(int let) { int function = let * 2; return function + width; } }
class Set { static int count = 4; }
class Array { String name = "arr"; public String toString() { return name; } }
class Symbol {} class Error2 {} class Math2 {} class Date { int day = 7; } class Promise {} class Number2 {}
class Proxy { int constructor = 1; int prototype = 2; int length = 3; int name = 4; int length() { return length; } int constructor() { return constructor; } static int name2 = 9; static int name() { return 5; } static int length2 = 6; }
class RegExp {} class JSON { void toJSON() {} } class BigInt {} class Window2 {} class Reflect {} class Function {} class Uint8Array {}
enum Color { RED, NONE }
interface Shape { double area(); default String info() { return "area " + area(); } }
record Point(int x, int y) implements Shape { static Point origin = new Point(0, 0); public double area() { return 0; } }
sealed interface Expr permits Num, Add {} record Num(int v) implements Expr {} record Add(Expr l, Expr r) implements Expr {}
static int eval(Expr e) { return switch (e) { case Num(int v) -> v; case Add(Expr l, Expr r) -> eval(l) + eval(r); }; }
int arguments = 5, undefined = 6;
static <T extends Comparable<T>> T max(ArrayList<T> l) { T best = l.get(0); for (T x : l) if (x.compareTo(best) > 0) best = x; return best; }
void main() {
  int await = 1, delete = 2, typeof = 3, in = 4, of = 5, eval = 6, NaN = 7, export = 8, debugger = 9, with = 10, async = 11, yield2 = 12, globalThis = 13, Infinity = 14, window = 15, self = 16, D = 17, N = 18, f = 19, t = 20;
  IO.println(await + delete + typeof + in + of + eval + NaN + export + debugger + with + async + yield2 + globalThis + Infinity + window + self + D + N + f + t + arguments + undefined);
  IO.println(new Map().get(5) + " " + Set.count + " " + new Array() + " " + new Date().day + " " + new Proxy().length() + new Proxy().constructor() + Proxy.name() + Proxy.name2 + Proxy.length2 + new Proxy().name + new Proxy().prototype);
  java.util.Map<String, Integer> m = new java.util.HashMap<>(); m.put("a", 1); IO.println(m); new Symbol(); new Promise(); new RegExp(); new JSON(); new BigInt(); new Reflect(); new Function(); new Uint8Array();
  IO.println(new Point(1, 2).info() + new Point(1, 2) + Point.origin + new Point(1, 2).equals(new Point(1, 2)) + eval(new Add(new Num(2), new Num(3))));
  ArrayList<Integer> l = new ArrayList<>(); l.add(4); l.add(9); l.add(2); IO.println(max(l)); int[] a = {3, 1, 2}; a[a[1]]++; a[0] += 2.7; IO.println(a[0] + " " + a[1]); char c = 'a'; c += 1; IO.println(c); String s = null; s += "x"; IO.println(s);
  long big = 1L << 40; big *= 3; IO.println(big + 0.5f); IO.println(big); int i = 0; i = i++ + ++i; IO.println(i); String text = """
      Hello
        Text "block"
      """; IO.print(text); outer: for (int x = 0; x < 3; x++) for (int y = 0; y < 3; y++) { if (y == 2) continue outer; if (x == 2) break outer; IO.print(x + "" + y + " "); } IO.println();
  Object o = 3.5; String r = switch (o) { case Integer q when q > 2 -> "int"; case Double d -> "double " + d; default -> "?"; }; IO.println(r); IO.println((Object) 'c' instanceof Character); var anon = new Object() { int v = 3; int twice() { return v * 2; } }; IO.println(anon.twice()); Runnable run = () -> IO.println("captured " + r); run.run(); IO.println(Color.valueOf("NONE")); try { Color.valueOf("X"); } catch (IllegalArgumentException ex) { IO.println(ex.getMessage()); } int[] n = null; try { n[0] = 1; } catch (NullPointerException ex) { IO.println("npe"); } try { ((Shape) null).area(); } catch (NullPointerException ex) { IO.println("npe2"); }
}
