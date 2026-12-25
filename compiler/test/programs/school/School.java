import java.util.*;
import java.util.function.*;
import java.util.stream.*;

/** What school programs use of the JDK. The output must be the same on the JVM and in Jaja. */
public class School {
  enum Color { RED, GREEN, BLUE; Color next() { return values()[(ordinal() + 1) % values().length]; } }

  static abstract class Animal implements Comparable<Animal> {
    protected String name; private int age;
    Animal(String name, int age) { this.name = name; this.age = age; }
    abstract String sound();
    int getAge() { return age; }
    public int compareTo(Animal o) { return Integer.compare(age, o.age); }
    @Override public String toString() { return name + "(" + age + ") says " + sound(); }
  }
  static class Dog extends Animal { Dog(String n, int a) { super(n, a); } String sound() { return "Woof"; } }
  static class Cat extends Animal { Cat(String n, int a) { super(n, a); } String sound() { return "Meow"; } }
  static class Node<T> { T value; Node<T> next; Node(T v, Node<T> n) { value = v; next = n; } }

  static void p(Object o) { System.out.println(o); }

  static void strings() {
    String s = "  Hello World  ", t = s.trim();
    p(t.length() + " " + t.charAt(4) + " " + t.substring(6) + " " + t.substring(0, 5) + " " + t.indexOf("o") + " " + t.lastIndexOf("o") + " " + t.indexOf('W') + " " + t.lastIndexOf('l'));
    p(t.toUpperCase() + t.toLowerCase() + t.contains("World") + t.startsWith("He") + t.endsWith("ld") + t.isEmpty() + "".isEmpty() + "  ".isBlank() + t.equalsIgnoreCase("hello world"));
    p(t.replace('l', 'L') + t.replace("World", "Java") + "a1b22".replaceAll("[0-9]+", "#") + t.concat("!") + "ab".repeat(3) + " x ".strip() + "|");
    p(Arrays.toString("a,b,,c,,".split(",")) + Arrays.toString("a b  c".split(" ")) + Arrays.toString("a:b:c".split(":", 2)) + Arrays.toString("abc".split("")));
    p(String.join("-", "a", "b", "c") + String.join("+", List.of("x", "y")) + String.valueOf(3.0) + String.valueOf(true) + String.valueOf('c') + String.valueOf(7) + String.valueOf(new char[] {'h', 'i'}));
    p("apple".compareTo("banana") + " " + "b".compareTo("a") + " " + "a".compareToIgnoreCase("B") + " " + "Java".hashCode() + " " + new String("x").equals("x") + " " + "abc".toCharArray().length);
    p(String.format("%5d|%-5s|%05.1f|%.2f|%x|%c|%b|%,d|%%|%s", 42, "ab", 3.14159, 2.5, 255, 'z', true, 1234567, List.of(1)));
    p("Zahl: %d".formatted(5));
    StringBuilder b = new StringBuilder("abc"); b.append(1).append('d').append(2.5).append(true).insert(0, "X").reverse(); p(b + " " + b.length() + " " + b.charAt(0) + " " + b.indexOf("X"));
    b = new StringBuilder("hello"); b.setCharAt(0, 'J'); b.deleteCharAt(4); b.delete(0, 1); b.replace(0, 1, "EE"); b.setLength(3); p(b.toString() + b.isEmpty());
    char c = 'a'; c++; c += 1; p(c + " " + (int) c + " " + (char) (c + 1) + " " + Character.isDigit('5') + Character.isLetter('x') + Character.isUpperCase('X') + Character.isLowerCase('X') + Character.toUpperCase('q') + Character.getNumericValue('7') + Character.isLetterOrDigit('_') + Character.isWhitespace(' ') + Character.toString('t') + Character.valueOf('v'));
  }

  static void numbers() {
    p(7 / 2 + " " + 7 % 3 + " " + -7 / 2 + " " + -7 % 3 + " " + 7 / 2.0 + " " + (1.0 / 3) + " " + 1e10 + " " + 100.0 + " " + 1.0f / 3 + " " + 5e-5 + " " + (0.1 + 0.2));
    p(Integer.MAX_VALUE + 1); p(Long.MAX_VALUE); p(1L << 40); p((byte) 200 + " " + (short) 70000 + " " + (int) 3.99 + " " + (int) -3.99 + " " + (long) 1e18 + " " + (int) 'A' + " " + (5 & 3) + (5 | 3) + (5 ^ 3) + (~5) + (-16 >> 2) + (-16 >>> 28));
    p(Math.max(3, 7) + Math.min(2.5, 1.5) + Math.abs(-4) + Math.pow(2, 10) + Math.sqrt(144) + " " + Math.round(2.5) + Math.round(-2.5) + Math.floor(-1.1) + Math.ceil(1.1) + " " + Math.PI + " " + Math.hypot(3, 4) + Math.signum(-3.0) + Math.floorMod(-7, 3) + Math.floorDiv(-7, 3) + Math.cbrt(27) + Math.log10(1000) + Math.exp(0) + Math.log(1) + Math.toRadians(180) + Math.toDegrees(Math.PI) + Math.rint(2.5) + Math.clamp(15, 0, 10));
    p(Integer.parseInt("-42") + Integer.valueOf(8) + " " + Double.parseDouble("2.5") + Integer.toString(5) + Integer.toBinaryString(10) + Integer.toHexString(255) + Integer.compare(3, 5) + Integer.parseInt("101", 2) + Integer.sum(1, 2) + Integer.max(4, 9) + Double.compare(1, 2) + Double.toString(1) + Long.parseLong("99") + Boolean.parseBoolean("true") + Integer.toString(255, 16) + Integer.toOctalString(8));
    Integer a = 127, b = 127; int i = a + b; a++; p(i + " " + a + " " + a.equals(128) + " " + a.compareTo(b) + " " + b.intValue() + b.doubleValue() + Double.valueOf(2).intValue() + " " + Double.isNaN(0.0 / 0) + 1 / 0.0 + Double.MAX_VALUE);
    double r = Math.random(); p(r >= 0 && r < 1); Random rnd = new Random(42); p(rnd.nextInt(100) + " " + rnd.nextInt(5, 10) + " " + rnd.nextDouble() + " " + rnd.nextBoolean() + " " + rnd.nextInt());
  }

  static void collections() {
    ArrayList<String> l = new ArrayList<>(); l.add("c"); l.add("a"); l.add(0, "b"); l.addAll(List.of("e", "d")); p(l + " " + l.size() + l.get(1) + l.contains("a") + l.indexOf("d") + l.isEmpty() + l.lastIndexOf("z"));
    l.remove(0); l.remove("a"); l.set(0, "z"); p(l); Collections.sort(l); p(l); l.sort(Comparator.reverseOrder()); p(l); Collections.reverse(l); p(l); l.removeIf(x -> x.equals("e")); l.forEach(x -> System.out.print(x + ";")); p("");
    for (Iterator<String> it = l.iterator(); it.hasNext();) if (it.next().equals("d")) it.remove(); p(l + " " + l.equals(List.of("z")) + l.subList(0, 1) + new ArrayList<>(l) + l.hashCode()); l.clear(); p(l.size());
    List<Integer> n = new ArrayList<>(List.of(5, 3, 8)); n.remove(Integer.valueOf(3)); n.remove(0); p(n + " " + Collections.max(List.of(4, 9, 2)) + Collections.min(List.of(4, 9, 2)) + Collections.frequency(List.of(1, 1, 2), 1)); List<Integer> k = new ArrayList<>(List.of(1, 2, 3)); Collections.swap(k, 0, 2); Collections.shuffle(k, new Random(1)); p(k.size());
    Map<String, Integer> m = new HashMap<>(); m.put("one", 1); m.put("two", 2); m.put("three", 3); m.put("one", 11); p(m + " " + m.get("one") + m.get("x") + m.containsKey("two") + m.containsValue(3) + m.size() + m.getOrDefault("q", 0) + m.remove("two") + m.keySet() + m.values()); for (Map.Entry<String, Integer> e : m.entrySet()) System.out.print(e.getKey() + "=" + e.getValue() + " "); p("");
    m.merge("one", 5, Integer::sum); m.putIfAbsent("new", 0); m.computeIfAbsent("len", String::length); m.computeIfPresent("new", (a, v) -> v + 1); m.replaceAll((a, v) -> v * 2); m.forEach((a, v) -> System.out.print(a + v + " ")); p(m.isEmpty());
    TreeMap<Integer, String> tm = new TreeMap<>(); tm.put(3, "c"); tm.put(1, "a"); tm.put(2, "b"); p(tm + " " + tm.firstKey() + tm.lastKey() + tm.firstEntry().getValue() + tm.headMap(2) + tm.ceilingKey(2)); Set<Integer> hs = new HashSet<>(List.of(3, 1, 2)); p(hs.add(3) + " " + hs + hs.contains(1) + hs.remove(1) + hs.size()); TreeSet<String> ts = new TreeSet<>(List.of("q", "b", "m")); p(ts + ts.first() + ts.last()); p(new LinkedHashSet<>(List.of(9, 8, 7)));
    LinkedList<Integer> ll = new LinkedList<>(); ll.add(1); ll.addFirst(0); ll.addLast(2); p(ll + " " + ll.getFirst() + ll.getLast() + ll.removeFirst() + ll.removeLast() + ll.peek() + ll.size()); Queue<Integer> q = new LinkedList<>(); q.offer(1); q.add(2); p(q.poll() + " " + q.peek() + q.isEmpty() + q.remove() + q.poll());
    Stack<Integer> st = new Stack<>(); st.push(1); st.push(2); p(st + " " + st.pop() + st.peek() + st.isEmpty() + st.empty() + st.size()); Deque<Integer> d = new ArrayDeque<>(); d.push(1); d.push(2); d.addLast(3); p(d + " " + d.pop() + d.pollLast() + d.peekFirst()); PriorityQueue<Integer> pq = new PriorityQueue<>(List.of(5, 1, 3)); p(pq.poll() + " " + pq.poll() + pq.size());
  }

  static void arrays() {
    int[] a = {5, 2, 9, 1}; Arrays.sort(a); p(Arrays.toString(a) + a.length + Arrays.stream(a).sum() + Arrays.binarySearch(a, 5)); int[][] g = new int[3][4]; g[1][2] = 7; p(Arrays.deepToString(g) + g[0].length); int[] c = Arrays.copyOf(a, 6); int[] e = a.clone(); e[0] = 99; Arrays.fill(c, 4); p(Arrays.toString(c) + a[0] + Arrays.equals(a, e) + Arrays.toString(Arrays.copyOfRange(a, 1, 3)));
    String[] s = {"pear", "fig", "apple"}; Arrays.sort(s); p(Arrays.toString(s) + Arrays.asList(s)); Arrays.sort(s, Comparator.comparing(String::length)); p(Arrays.toString(s)); Integer[] big = {3, 1, 2}; Arrays.sort(big, Collections.reverseOrder()); p(Arrays.toString(big)); double[] d = new double[2]; boolean[] f = new boolean[2]; char[] ch = {'x', 'a'}; Arrays.sort(ch); p(Arrays.toString(d) + Arrays.toString(f) + Arrays.toString(ch) + new String(ch)); int[][] jag = {{1}, {2, 3}}; int sum = 0; for (int[] row : jag) for (int v : row) sum += v; p(sum);
  }

  static void objects() {
    List<Animal> z = new ArrayList<>(List.of(new Dog("Rex", 5), new Cat("Mia", 3))); Collections.sort(z); for (Animal x : z) p(x); z.sort(Comparator.comparing(x -> x.name)); p(z.get(0).name + (z.get(0) instanceof Cat) + z.get(0).getClass().getSimpleName()); z.sort(Comparator.comparingInt(Animal::getAge).reversed().thenComparing(x -> x.name)); p(z);
    Node<String> h = null; for (String v : new String[] {"a", "b", "c"}) h = new Node<>(v, h); for (var x = h; x != null; x = x.next) System.out.print(x.value); p("");
    Color c = Color.BLUE; p(c.next() + " " + Color.valueOf("GREEN").ordinal() + c.name() + c.compareTo(Color.RED) + Arrays.toString(Color.values()) + (c == Color.BLUE)); switch (c) { case RED: p("r"); break; case BLUE: p("b"); default: p("fall"); } p(switch (c) { case RED, GREEN -> 1; case BLUE -> { int q = 4; yield q * 2; } });
    Map<Color, Integer> em = new EnumMap<>(Color.class); em.put(Color.GREEN, 2); em.put(Color.RED, 1); p(em); Object o = 42; if (o instanceof Integer i && i > 40) p("int " + i); p(Objects.equals(null, null) + " " + Objects.hash(1, 2, 3) + Objects.requireNonNullElse(null, "d") + Objects.isNull(o)); Optional<String> op = Optional.of("v"); p(op.get() + op.isPresent() + op.map(String::toUpperCase).orElse("n") + Optional.empty().isPresent() + op);
  }

  static void errors() {
    try { Object o = "s"; Integer i = (Integer) o; } catch (ClassCastException e) { p("cast"); } try { int x = 5 / (args0 - args0); } catch (ArithmeticException e) { p(e.getMessage()); } finally { p("finally"); } try { int[] z = new int[2]; z[2] = 1; } catch (Exception e) { p(e.getClass().getName() + e.getMessage()); }
    try { new ArrayList<Integer>().get(0); } catch (IndexOutOfBoundsException e) { p(e.getMessage()); } try { Integer.parseInt("x"); } catch (NumberFormatException e) { p(e.getMessage()); } try { "abc".charAt(5); } catch (StringIndexOutOfBoundsException e) { p("sioobe"); } try { throw new IllegalArgumentException("bad"); } catch (IllegalStateException | IllegalArgumentException e) { p(e); } try { List.of(1).add(2); } catch (UnsupportedOperationException e) { p("immutable"); } try { new Stack<Integer>().pop(); } catch (EmptyStackException e) { p("empty"); } try { rec(1); } catch (StackOverflowError e) { p("deep"); } try { new ArrayList<Integer>().iterator().next(); } catch (NoSuchElementException e) { p("none"); } try { List<Integer> l = new ArrayList<>(List.of(1, 2, 3)); for (int x : l) l.remove(0); } catch (ConcurrentModificationException e) { p("cme"); }
  }
  static int args0 = 1; static int rec(int n) { return rec(n + 1) + 1; }

  static void lambdas() {
    Function<Integer, Integer> f = x -> x * 2; BiFunction<Integer, Integer, Integer> g = (a, b) -> a + b; Supplier<String> s = () -> "sup"; Predicate<String> e = String::isEmpty; UnaryOperator<String> u = String::trim; Consumer<String> c = System.out::println; Runnable r = () -> p("run"); r.run(); c.accept(s.get() + f.apply(4) + g.apply(1, 2) + e.negate().test("x") + u.apply(" t ") + f.andThen(x -> x + 1).apply(3)); BinaryOperator<Integer> mx = Math::max; p(mx.apply(3, 8)); IntBinaryOperator ib = (a, b) -> a * b; p(ib.applyAsInt(3, 4));
    List<Integer> n = List.of(4, 1, 3, 2); p(n.stream().filter(x -> x > 1).map(x -> x * x).sorted().collect(Collectors.toList()) + " " + n.stream().mapToInt(Integer::intValue).sum() + n.stream().reduce(0, Integer::sum) + n.stream().mapToInt(x -> x).max().getAsInt() + n.stream().mapToDouble(x -> x).average().getAsDouble() + n.stream().anyMatch(x -> x == 3) + n.stream().allMatch(x -> x > 3) + n.stream().count() + n.stream().limit(2).toList() + n.stream().skip(3).toList());
    p(IntStream.range(0, 5).mapToObj(i -> "" + i).collect(Collectors.joining(",", "[", "]")) + IntStream.rangeClosed(1, 5).sum() + IntStream.of(3, 1).boxed().toList() + Stream.of("b", "a", "b").distinct().sorted().toList() + Stream.of("aa", "b", "cc").collect(Collectors.groupingBy(String::length)) + Stream.iterate(1, x -> x * 2).limit(5).toList()); n.stream().sorted(Comparator.reverseOrder()).forEach(x -> System.out.print(x)); p(n.stream().max(Integer::compare).get()); p(Stream.of("x", "yy").collect(Collectors.toMap(x -> x, String::length)));
  }

  public static void main(String[] args) {
    List<Runnable> parts = List.of(School::strings, School::numbers, School::collections, School::arrays, School::objects, School::errors, School::lambdas);
    for (int i = 0; i < parts.size(); i++) { p("--- " + i); parts.get(i).run(); }
    long start = System.currentTimeMillis(); p(System.nanoTime() > 0 && start > 0);
  }
}
