import nrw.*;
import java.util.Random;

/** Random calls on all NRW classes; test/nrw.sh runs it with the official classes too and compares. */
public class Nrw {
  static class Zahl implements ComparableContent<Zahl> {
    final int n;
    Zahl(int n) { this.n = n; }
    public boolean isGreater(Zahl o) { return n > o.n; }
    public boolean isEqual(Zahl o) { return n == o.n; }
    public boolean isLess(Zahl o) { return n < o.n; }
  }
  static String s = "";
  static void out(Object o) { s += o + " "; if (s.length() > 100) { System.out.println(s); s = ""; } }
  static void flush() { System.out.println(s); s = ""; }
  static void inorder(BinarySearchTree<Zahl> t) { if (!t.isEmpty()) { s += "("; inorder(t.getLeftTree()); out(t.getContent().n); inorder(t.getRightTree()); s += ")"; } else if (t.getLeftTree() != null || t.getRightTree() != null) out("!"); }
  static void all(List<Integer> l) { for (l.toFirst(); l.hasAccess(); l.next()) out(l.getContent()); }
  static void vs(List<Vertex> l) { String t = "v"; for (; l.hasAccess(); l.next()) t += l.getContent().getID(); out(t); }
  static void es(List<Edge> l) { String t = "e"; for (; l.hasAccess(); l.next()) t += l.getContent().getWeight(); out(t); }
  public static void main(String[] args) {
    Random r = new Random(7);
    Stack<Integer> st = new Stack<>(); Queue<Integer> q = new Queue<>();
    for (int i = 0; i < 300; i++) { int k = r.nextInt(7); if (k < 3) { st.push(i); q.enqueue(i); } else if (k < 6) { st.pop(); q.dequeue(); } else { st.push(null); q.enqueue(null); } out(st.isEmpty() + "" + st.top() + q.front()); }
    flush();
    List<Integer> l = new List<>(), m = new List<>();
    for (int i = 0; i < 1500; i++) {
      switch (r.nextInt(12)) {
        case 0 -> l.append(i); case 1, 2 -> l.insert(i); case 3 -> l.remove(); case 4 -> l.toFirst(); case 5 -> l.toLast(); case 6, 7 -> l.next(); case 8 -> l.setContent(-i); case 9 -> { m.append(i); if (i % 5 == 0) { l.concat(m); out(m.isEmpty()); } }
        case 10 -> l.concat(i % 2 == 0 ? null : l); default -> { l.insert(null); l.append(null); l.setContent(null); }
      }
      out(l.getContent() + "" + l.hasAccess() + l.isEmpty()); if (i % 100 == 0) all(l);
    }
    flush();
    BinarySearchTree<Zahl> b = new BinarySearchTree<>(); out(b.getContent()); out(b.getLeftTree());
    for (int i = 0; i < 400; i++) { Zahl z = new Zahl(r.nextInt(40)); int k = r.nextInt(5); if (k < 2) b.insert(z); else if (k < 4) b.remove(z); else { Zahl f = b.search(z); out(f == null ? "-" : f.n); } if (i % 10 == 0) inorder(b); }
    b.insert(null); b.remove(null); out(b.search(null)); flush();
    BinaryTree<String> e = new BinaryTree<>(), t = new BinaryTree<>("a", new BinaryTree<>("b"), null), n = new BinaryTree<>(null);
    out(e.isEmpty()); out(e.getLeftTree() == null); out(n.isEmpty()); out(t.getRightTree().isEmpty()); e.setLeftTree(t); out(e.getLeftTree() == null); e.setContent("x"); out(e.getRightTree().isEmpty()); e.setLeftTree(t); e.setRightTree(null); out(e.getLeftTree().getLeftTree().getContent()); e.setContent(null); out(e.getContent()); out(e.getRightTree() != null); flush();
    Graph g = new Graph(); out(g.isEmpty());
    for (int i = 0; i < 400; i++) {
      Vertex a = g.getVertex("" + r.nextInt(8)), c = g.getVertex("" + r.nextInt(8));
      switch (r.nextInt(8)) {
        case 0, 1 -> g.addVertex(new Vertex("" + r.nextInt(8))); case 2, 3, 4 -> { if (a != null && c != null) g.addEdge(new Edge(a, c, i)); }
        case 5 -> { if (a != null && r.nextInt(4) == 0) g.removeVertex(a); } case 6 -> { if (a != null && c != null) { Edge x = g.getEdge(a, c); out(x == null ? "none" : x.getWeight()); if (x != null && i % 3 == 0) g.removeEdge(x); } }
        default -> { if (a != null) { var nb = g.getNeighbours(a); out(nb.hasAccess()); nb.toFirst(); vs(nb); var ne = g.getEdges(a); out(ne.hasAccess()); ne.toFirst(); es(ne); a.setMark(true); } g.addVertex(null); g.addEdge(null); g.addEdge(new Edge(a, a, 1)); g.addEdge(new Edge(a, new Vertex("0"), 1)); }
      }
      if (i % 20 == 0) { vs(g.getVertices()); es(g.getEdges()); out(g.allVerticesMarked()); g.setAllEdgeMarks(i % 40 == 0); out(g.allEdgesMarked()); g.setAllVertexMarks(i % 60 == 0); }
    }
    flush();
  }
}
