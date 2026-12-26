import java.util.*;
import java.util.concurrent.*;

/** Collections that may change while a program walks through them, and the others, which complain. */
public class Concurrent {
  static void check(String name, Collection<String> c) {
    try {
      c.addAll(List.of("a", "b", "c", "d"));
      StringBuilder seen = new StringBuilder();
      for (String s : c) {
        seen.append(s);
        if (s.equals("b")) {
          c.remove("b");
        }
      }
      for (Iterator<String> i = c.iterator(); i.hasNext();) {
        if (i.next().equals("c")) {
          i.remove();
        }
      }
      System.out.println(name + " " + seen + " " + c);
      c.forEach(s -> { if (s.equals("a")) c.remove(s); });
      System.out.println(name + " " + c + " " + c.size());
    } catch (RuntimeException e) {
      System.out.println(name + " " + e.getClass().getSimpleName());
    }
  }

  public static void main(String[] args) {
    check("ConcurrentLinkedQueue", new ConcurrentLinkedQueue<>());
    check("ConcurrentLinkedDeque", new ConcurrentLinkedDeque<>());
    check("ArrayList", new ArrayList<>());
    check("LinkedList", new LinkedList<>());
    Map<String, Integer> map = new ConcurrentHashMap<>(Map.of("x", 1, "y", 2, "z", 3));
    for (String k : map.keySet()) {
      if (k.equals("x")) {
        map.remove(k);
      }
    }
    map.forEach((k, v) -> { if (v == 2) map.remove(k); });
    for (Map.Entry<String, Integer> e : map.entrySet()) {
      map.put("new", e.getValue());
    }
    System.out.println(map.containsKey("x") + " " + map.containsKey("y") + " " + map.get("z") + " " + map.get("new"));
  }
}
