import java.util.*;
abstract class Regal<T> { abstract void lege(T t); T hole(T t) { lege(t); return t; } void alle(T... ts) { for (T t : ts) lege(t); } }
interface Prüfer<T extends Comparable<T>> { boolean ok(T a, T b); default boolean beide(T a, T b) { return ok(a, b) && ok(b, a); } }
class Buch implements Comparable<Buch> { int n; Buch(int n) { this.n = n; } public int compareTo(Buch o) { return n - o.n; } public String toString() { return "B" + n; } }
class Buchregal extends Regal<Buch> { void lege(Buch b) { System.out.println("lege " + b); } }
class Feinregal extends Buchregal { @Override void lege(Buch b) { System.out.print("fein "); super.lege(b); } }
class Gleich implements Prüfer<Buch> { public boolean ok(Buch a, Buch b) { return a.compareTo(b) == 0; } }
interface Quelle<T> { T gib(); } class Zufall implements Quelle<Integer> { public Integer gib() { return 4; } }
class Kette<K extends Comparable<K>, V> { TreeMap<K, V> m = new TreeMap<>(); void setze(K k, V v) { m.put(k, v); } }
class Zaehler extends Kette<String, Integer> { @Override void setze(String k, Integer v) { super.setze(k, m.getOrDefault(k, 0) + v); } }
public class Generics { public static void main(String[] a) {
  Regal<Buch> r = new Feinregal(); r.hole(new Buch(3)); r.alle(new Buch(1), new Buch(2));
  System.out.println(new Gleich().beide(new Buch(1), new Buch(1))); Prüfer<Buch> p = (x, y) -> x.n < y.n; System.out.println(p.beide(new Buch(1), new Buch(2)));
  Quelle<Integer> q = new Zufall(); System.out.println(q.gib() + 1); Kette<String, Integer> k = new Zaehler(); k.setze("a", 2); k.setze("a", 5); System.out.println(k.m);
  try { ((Regal) r).lege("kein Buch"); } catch (ClassCastException e) { System.out.println("CCE"); }
} }
