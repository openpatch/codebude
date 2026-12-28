package jaja.compiler;

import com.sun.tools.javac.code.*;
import com.sun.tools.javac.code.Symbol.*;
import com.sun.tools.javac.comp.*;
import com.sun.tools.javac.jvm.ByteCodes;
import com.sun.tools.javac.jvm.PoolConstant.LoadableConstant;
import com.sun.tools.javac.tree.*;
import com.sun.tools.javac.tree.JCTree.*;
import com.sun.tools.javac.util.*;
import java.util.*;
import java.util.List;

/**
 * Java source to JavaScript. javac parses, checks and desugars; this class only writes JavaScript
 * from the desugared trees. Every reachable method becomes a plain function. Methods that can reach
 * learner code additionally become a generator ("name$$g") that can pause.
 */
public class ToJs {
  static Types types; static Symtab syms; static String learner; static boolean all;
  static final Map<ClassSymbol, JCClassDecl> classes = new LinkedHashMap<>();
  static final Map<ClassSymbol, JCCompilationUnit> units = new HashMap<>();
  static final Map<MethodSymbol, JCMethodDecl> methods = new LinkedHashMap<>();
  static final Map<MethodSymbol, ClassSymbol> ownerOf = new HashMap<>();
  static final StringBuilder out = new StringBuilder();
  static final Set<String> warnings = new TreeSet<>();

  /** Double.toString; the browser has its own, see Numbers. */
  static java.util.function.DoubleFunction<String> print = Double::toString;
  /** Told which phase starts. */
  static java.util.function.Consumer<String> trace = p -> {};

  /** What a conversion made. js is null if there were errors. */
  public record Result(String js, String summary, List<String> jdkMembers, List<String> learnerJdkMembers, List<String> warnings) {}

  /** Converts what a compiler has desugared. One conversion at a time: the state is static. */
  static Result convert(Symtab symtab, Types t, Iterable<? extends Pair<Env<AttrContext>, JCClassDecl>> desugared,
      String runtime, String learnerPrefix, boolean allPausable, String[] entries) {
    reset(); syms = symtab; types = t; learner = learnerPrefix; all = allPausable;
    entryNames = Set.of(entries);
    for (var p : desugared) {
      JCClassDecl c = p.snd; classes.put(c.sym, c); units.put(c.sym, p.fst.toplevel);
      for (JCTree d : c.defs) if (d instanceof JCMethodDecl m) { methods.put(m.sym, m); ownerOf.put(m.sym, c.sym); }
    }
    trace.accept("packages"); packetFamilies();
    trace.accept("reach"); new Reach().run(entries);
    trace.accept("colours"); Colors.run();
    trace.accept("write"); emitAll();
    trace.accept("stand-ins"); String js = runtime + "\n" + stubs(runtime) + out;
    String summary = "classes " + classes.size() + " reachable " + Reach.live.size() + "; methods " + methods.size() + " reachable "
        + Reach.reached.size() + ", pausable " + Colors.gen.size() + "; " + out.length() / 1024 + " kB";
    Result r = new Result(js, summary, List.copyOf(Reach.jdk), List.copyOf(Reach.learnerJdk), List.copyOf(warnings));
    reset();
    return r;
  }
  private static void reset() {
    types = null; syms = null; out.setLength(0);
    classes.clear(); units.clear(); methods.clear(); ownerOf.clear(); warnings.clear(); fieldNames.clear(); emitted.clear();
    packet.clear(); closures.clear();
    Reach.live.clear(); Reach.reached.clear(); Reach.virtuals.clear(); Reach.jdk.clear(); Reach.learnerJdk.clear(); Reach.literals.clear(); Reach.samImpl.clear(); Reach.calls.clear(); Reach.lambdaIfaces.clear();
    Colors.gen.clear(); Colors.family.clear(); Colors.genFamilies.clear();
  }

  // ---------------------------------------------------------------- names
  /** JavaScript's own names that the runtime uses: a class of the same name in the default package gets a prefix. */
  static final Set<String> GLOBALS = Set.of("Array", "ArrayBuffer", "BigInt", "BigInt64Array", "BigUint64Array", "Blob", "Boolean", "DataView", "Date", "Error", "Float32Array", "Float64Array", "Function", "Infinity", "Int16Array", "Int32Array", "Int8Array", "Intl", "JSON", "Map", "Math", "NaN", "Number", "Object", "Promise", "Proxy", "RangeError", "Reflect", "RegExp", "Set", "String", "Symbol", "TextDecoder", "TextEncoder", "TypeError", "Uint16Array", "Uint32Array", "Uint8Array", "URL", "WeakMap", "WeakRef", "WeakSet");
  static String cn(Symbol c) {
    String n = c.flatName().toString();
    if (n.indexOf('.') >= 0) return n.replace('.', '_');
    int i = n.indexOf('$'); return taken(i < 0 ? n : n.substring(0, i)) ? "$$" + n : n;
  }
  static boolean taken(String n) { return GLOBALS.contains(n) || Gen.RESERVED.contains(n); }
  static String tn(Type t) {
    t = types.erasure(t);
    if (t.hasTag(TypeTag.ARRAY)) return tn(types.elemtype(t)) + "_A";
    if (t.isPrimitiveOrVoid()) return t.toString();
    return t.tsym.name.isEmpty() ? cn(t.tsym) : t.tsym.name.toString();
  }
  static String mn(MethodSymbol m) {
    StringBuilder s = new StringBuilder(m.isConstructor() ? "$init" : m.name.toString());
    s.append('$');
    boolean f = true;
    for (Type p : m.externalType(types).getParameterTypes()) { if (!f) s.append('$'); f = false; s.append(tn(p)); }
    if (!m.isConstructor() && !m.isStatic() && !m.name.toString().startsWith("lambda$")) {
      if ((m.flags() & Flags.PRIVATE) != 0) s.append("$p$").append(cn(m.owner));
      else { String q = packet.get(m); if (q != null) s.append("$k$").append(q); }
    }
    if (m.isConstructor()) s.append("$c$").append(cn(m.owner));
    return s.toString();
  }

  // ---- package-private method families -------------------------------------------------------
  /** The package qualifier of a method, or null: override components (methods linked by
   *  overriding, which share one JS name on the prototype chain) that contain a package-private
   *  source method get that package, like private methods get their owner's. */
  static final Map<MethodSymbol, String> packet = new HashMap<>();
  /** Supertype lists per class, for the family walk. */
  static final Map<ClassSymbol, java.util.List<Type>> closures = new HashMap<>();

  static boolean packetPrivate(MethodSymbol m) {
    return (m.flags() & (Flags.PUBLIC | Flags.PROTECTED | Flags.PRIVATE)) == 0;
  }

  /** The package of a class as a JS name part; the default package is the empty string. */
  static String packetName(Symbol s) {
    while (s != null && !(s instanceof PackageSymbol)) s = s.owner;
    return s == null ? "" : s.flatName().toString().replace('.', '_').replace('$', '_');
  }

  static MethodSymbol packetRoot(Map<MethodSymbol, MethodSymbol> up, MethodSymbol m) {
    MethodSymbol r = m, p;
    while ((p = up.get(r)) != null && p != r) r = p;
    up.put(m, r); // path compression
    return r;
  }

  /**
   * Package-private methods are inherited only within their package, so two same-named ones in
   * different packages are different methods, but on one JS prototype chain they would shadow
   * each other. Every override component that contains a package-private source method therefore
   * gets that package as a name qualifier. (All package-private members of one component share a
   * single package: such methods are overridden only within their package, and visibility cannot
   * narrow.) Components that reach a class-file method stay plain: the runtime provides those
   * under their plain names.
   */
  static void packetFamilies() {
    Map<MethodSymbol, MethodSymbol> up = new HashMap<>();
    Map<MethodSymbol, String> pkg = new HashMap<>();      // component root -> package
    Set<MethodSymbol> anchored = new HashSet<>();         // component roots reaching a class-file method
    Set<MethodSymbol> foreign = new HashSet<>();          // class-file methods met on the walks
    for (MethodSymbol m : methods.keySet()) {
      if (m.isStatic() || m.isConstructor() || !(m.owner instanceof ClassSymbol c)) continue;
      for (Type s : closures.computeIfAbsent(c, k -> types.closure(k.type))) {
        if (s.tsym == c) continue;
        for (Symbol x : s.tsym.members().getSymbolsByName(m.name)) {
          if (x instanceof MethodSymbol y && !y.isStatic() && !y.isConstructor()
              && (m.overrides(y, c, types, false) || (m.flags() & Flags.BRIDGE) != 0
                  && types.isSameTypes(m.erasure(types).getParameterTypes(), y.erasure(types).getParameterTypes()))) {
            MethodSymbol ra = packetRoot(up, m), rb = packetRoot(up, y);
            if (ra != rb) {
              up.put(ra, rb);
              String pa = pkg.remove(ra), pb = pkg.remove(rb);
              if (pa != null) pkg.put(rb, pa); else if (pb != null) pkg.put(rb, pb);
              if (anchored.remove(ra) | anchored.remove(rb)) anchored.add(rb);
            }
            if (!source(y.owner)) foreign.add(y);
          }
        }
      }
    }
    for (MethodSymbol m : methods.keySet()) {
      if (m.isStatic() || m.isConstructor()) continue;
      if (packetPrivate(m)) pkg.merge(packetRoot(up, m), packetName(m.owner), (a, b) -> a);
    }
    for (MethodSymbol y : foreign) anchored.add(packetRoot(up, y));
    for (MethodSymbol m : methods.keySet()) {
      if (m.isStatic() || m.isConstructor()) continue;
      MethodSymbol root = packetRoot(up, m);
      String q = pkg.get(root);
      if (q != null && !anchored.contains(root)) packet.put(m, q);
    }
  }
  static final Map<VarSymbol, String> fieldNames = new HashMap<>();
  static String fn(VarSymbol v) {
    return fieldNames.computeIfAbsent(v, k -> {
      if (!v.isStatic() && v.owner instanceof ClassSymbol c)
        for (Type s = types.supertype(c.type); s.hasTag(TypeTag.CLASS); s = types.supertype(s))
          for (Symbol x : s.tsym.members().getSymbolsByName(v.name)) if (x.kind == Kinds.Kind.VAR && !x.isStatic()) return "_" + v.name + "$" + cn(c);
      return "_" + v.name;
    });
  }
  /** The prefix names the learner's packages, or with "!" the packages/classes which are not the learner's ("!a.,b.,Color"). */
  static boolean isLearner(Symbol c) { return isLearner(c.flatName().toString(), learner); }
  static boolean isLearner(String n, String prefix) {
    if (!prefix.startsWith("!")) return n.startsWith(prefix);
    for (String p : prefix.substring(1).split(",")) if (p.endsWith(".") ? n.startsWith(p) : n.equals(p)) return false;
    return true;
  }
  static Set<String> entryNames = Set.of();
  /** JDK methods the runtime can pause in. */
  static boolean sleeps(MethodSymbol m) {
    return switch (m.owner.flatName().toString()) {
      case "java.lang.Thread" -> m.name.contentEquals("sleep");
      case "java.lang.IO" -> m.name.contentEquals("readln");
      case "java.util.Scanner" -> m.type.getParameterTypes().isEmpty() && READING.contains(m.name.toString());
      default -> false;
    };
  }
  /** What waits for input; all of them have a pausable version in runtime.js. */
  static final Set<String> READING = Set.of("next", "nextLine", "nextInt", "nextLong", "nextDouble", "nextBoolean", "hasNext", "hasNextLine", "hasNextInt", "hasNextDouble");
  static boolean source(Symbol c) { return classes.containsKey(c); }
  static MethodSymbol resolve(ClassSymbol c, MethodSymbol m) { return m.implementation(c, types, true); }

  // ---------------------------------------------------------------- lambdas
  record Indy(MethodSymbol sam, MethodSymbol impl, int kind, Type samErased, Type inst, Type iface) {}
  static Indy indy(JCMethodInvocation t) {
    Symbol s = TreeInfo.symbol(t.meth);
    if (!(s instanceof DynamicMethodSymbol d) || !d.bsm.owner.flatName().toString().equals("java.lang.invoke.LambdaMetafactory")) return null;
    Type iface = d.type.getReturnType();
    MethodHandleSymbol h = (MethodHandleSymbol) d.staticArgs[1];
    MethodSymbol sam = (MethodSymbol) types.findDescriptorSymbol(iface.tsym);
    return new Indy(sam, (MethodSymbol) h.baseSymbol(), h.referenceKind(), (Type) d.staticArgs[0], (Type) d.staticArgs[2], iface);
  }

  // ---------------------------------------------------------------- which methods are needed
  static class Reach extends com.sun.tools.javac.tree.TreeScanner {
    static final Set<ClassSymbol> live = new LinkedHashSet<>();
    static final Set<MethodSymbol> reached = new LinkedHashSet<>();
    static final Set<MethodSymbol> virtuals = new LinkedHashSet<>();
    static final Set<String> jdk = new TreeSet<>();
    /** the ones the learner's own code uses */
    static final Set<String> learnerJdk = new TreeSet<>();
    static final Map<MethodSymbol, Set<MethodSymbol>> samImpl = new HashMap<>();
    static final Map<MethodSymbol, Set<MethodSymbol>> calls = new HashMap<>();
    static final Set<Symbol> lambdaIfaces = new LinkedHashSet<>();
    final Deque<MethodSymbol> work = new ArrayDeque<>();
    MethodSymbol cur;
    void run(String[] entries) {
      for (var c : classes.keySet()) for (String e : entries) if (c.flatName().toString().equals(e)) { live(c); for (var m : methods.keySet()) if (m.owner == c) add(m); }
      boolean again = true;
      while (again) {
        while (!work.isEmpty()) { cur = work.pop(); scan(methods.get(cur).body); }
        again = false;
        for (var c : new ArrayList<>(live)) for (var v : new ArrayList<>(virtuals)) if (sub(c, v.owner)) {
          MethodSymbol i = resolve(c, v); if (i != null && methods.containsKey(i) && reached.add(i)) { work.add(i); again = true; }
          if (i != null && !mn(i).equals(mn(v))) again |= bridges(c, v); // it has other parameter types: v stands in a generic type
        }
        // A field lookup via object.getClass() can reach any live class. Keep field types
        // even when a private field is the only reference to its declared type.
        boolean fields = fieldLookup(), members = methodLookup();
        if (fields || members) for (var c : new ArrayList<>(live)) {
          boolean inspectMethods = members && reflected(c);
          if (!fields && !inspectMethods) continue;
          for (JCTree d : classes.get(c).defs) {
            if (d instanceof JCVariableDecl v && (v.sym.flags() & Flags.SYNTHETIC) == 0) again |= reflect(v.sym.type);
            if (inspectMethods && d instanceof JCMethodDecl m && !reached.contains(m.sym) && reflectedMethod(m.sym)) {
              reached.add(m.sym); work.add(m.sym); again = true;
            }
          }
        }
        // JDK code may call any method that overrides a JDK method
        for (var c : new ArrayList<>(live)) for (JCTree d : classes.get(c).defs) if (d instanceof JCMethodDecl m && !reached.contains(m.sym) && !m.sym.isStatic() && !m.sym.isConstructor() && overridesJdk(m.sym, c)) { reached.add(m.sym); work.add(m.sym); again = true; }
      }
    }
    static final Set<ClassSymbol> literals = new HashSet<>();
    /** The methods javac adds so that a call through a generic type finds the method with the real types. */
    boolean bridges(ClassSymbol c, MethodSymbol v) {
      boolean r = false;
      for (Type s : types.closure(c.type)) if (source(s.tsym)) for (Symbol x : s.tsym.members().getSymbolsByName(v.name))
        if (x instanceof MethodSymbol y && (y.flags() & Flags.BRIDGE) != 0 && mn(y).equals(mn(v)) && methods.containsKey(y) && reached.add(y)) { work.add(y); r = true; }
      return r;
    }
    static boolean fieldLookup() {
      return jdk.contains("java_lang_Class#getDeclaredField$String") || jdk.contains("java_lang_Class#getField$String")
          || jdk.contains("java_lang_Class#getFields$") || jdk.contains("java_lang_Class#getDeclaredFields$");
    }
    static boolean methodLookup() {
      return jdk.contains("java_lang_Class#getMethods$") || jdk.contains("java_lang_Class#getDeclaredFields$");
    }
    static boolean reflected(ClassSymbol c) { return !c.isInterface() && (isLearner(c) || literals.contains(c)); }
    static boolean reflectedMethod(MethodSymbol m) {
      String n = m.name.toString(); int k = m.externalType(types).getParameterTypes().size();
      return m.isConstructor() ? k == 0 : !m.isStatic() && (m.flags() & Flags.PUBLIC) != 0 && (k == 0 && (n.startsWith("get") || n.startsWith("is")) || k == 1 && n.startsWith("set"));
    }
    /** Objects of this type may be created when an object is read from a file. */
    boolean reflect(Type t) {
      if (t.hasTag(TypeTag.ARRAY)) return reflect(types.elemtype(t));
      boolean r = false; for (Type a : t.getTypeArguments()) r |= reflect(a);
      if (t.tsym instanceof ClassSymbol c && source(c) && (!live.contains(c) || !c.isInterface() && !reflected(c))) { literals.add(c); live(c); r = true; }
      return r;
    }
    static boolean overridesJdk(MethodSymbol m, ClassSymbol c) {
      for (Type s : types.closure(c.type)) if (s.tsym != c && !source(s.tsym)) for (Symbol x : s.tsym.members().getSymbolsByName(m.name)) if (x instanceof MethodSymbol y && !y.isStatic() && (m.overrides(y, c, types, false) || (m.flags() & Flags.BRIDGE) != 0 && types.isSameTypes(m.erasure(types).getParameterTypes(), y.erasure(types).getParameterTypes()))) return true;
      return false;
    }
    static boolean sub(Symbol c, Symbol of) { return ((ClassSymbol) c).isSubClass(of, types); }
    void jdk(String n) { jdk.add(n); if (cur != null && isLearner(cur.owner)) learnerJdk.add(n); }
    void add(MethodSymbol m) { if (methods.containsKey(m)) { if (reached.add(m)) work.add(m); } }
    void live(ClassSymbol c) {
      if (!source(c) || !live.add(c)) return;
      for (Type s : types.closure(c.type)) if (source(s.tsym)) live((ClassSymbol) s.tsym);
      MethodSymbol old = cur; cur = null;
      for (JCTree d : classes.get(c).defs) if (!(d instanceof JCMethodDecl)) scan(d);
      cur = old;
    }
    void call(MethodSymbol m, boolean virtual) {
      m = base(m);
      if (cur != null) calls.computeIfAbsent(cur, k -> new LinkedHashSet<>()).add(m);
      if (m.owner instanceof ClassSymbol c) { live(c); if (!source(c) && c != syms.arrayClass) jdk(cn(c) + (m.isStatic() ? "." : "#") + mn(m)); }
      if (virtual) virtuals.add(m);
      add(m);
    }
    @Override public void visitApply(JCMethodInvocation t) {
      Indy i = indy(t);
      if (i != null) {
        lambdaIfaces.add(i.iface.tsym); live((ClassSymbol) i.iface.tsym);
        samImpl.computeIfAbsent(i.sam, k -> new LinkedHashSet<>()).add(i.impl);
        MethodSymbol old = cur; cur = null; call(i.impl, !i.impl.isStatic() && !i.impl.isConstructor()); cur = old;
        if (i.impl.isConstructor()) live((ClassSymbol) i.impl.owner);
      } else if (TreeInfo.symbol(t.meth) instanceof MethodSymbol m && !(m instanceof DynamicMethodSymbol)) {
        boolean sup = t.meth instanceof JCFieldAccess f && isSuper(f.selected);
        call(m, !m.isStatic() && !m.isConstructor() && !sup);
      }
      super.visitApply(t);
    }
    @Override public void visitNewClass(JCNewClass t) { live((ClassSymbol) t.type.tsym); call((MethodSymbol) t.constructor, false); super.visitNewClass(t); }
    @Override public void visitSelect(JCFieldAccess t) {
      // a class literal: the class may be created through reflection
      if (t.name.contentEquals("class") && types.erasure(t.selected.type).tsym instanceof ClassSymbol c && source(c)) { live(c); literals.add(c); if (isLearner(c)) for (JCTree d : classes.get(c).defs) if (d instanceof JCMethodDecl m && m.sym.isConstructor()) add(m.sym); }
      if (t.sym instanceof VarSymbol v && v.isStatic() && v.owner instanceof ClassSymbol c) { live(c); if (!source(c) && v.getConstValue() == null && !v.name.contentEquals("class")) jdk(cn(c) + "." + fn(v)); } super.visitSelect(t); }
    @Override public void visitIdent(JCIdent t) { if (t.sym instanceof VarSymbol v && v.isStatic() && v.owner instanceof ClassSymbol c) live(c); super.visitIdent(t); }
    @Override public void visitTypeTest(JCInstanceOf t) { if (t.pattern.type.tsym instanceof ClassSymbol c) live(c); super.visitTypeTest(t); }
  }
  static boolean isSuper(JCTree t) { Name n = TreeInfo.name(t); return n != null && n.contentEquals("super"); }
  /** The symbol as declared, not a copy made for a use. */
  static MethodSymbol base(MethodSymbol m) { return (MethodSymbol) m.baseSymbol(); }

  // ---------------------------------------------------------------- which methods can pause
  static class Colors {
    static final Set<MethodSymbol> gen = new HashSet<>();
    /** the topmost methods a method overrides: all methods of one family share their colour */
    static final Map<MethodSymbol, Set<MethodSymbol>> family = new HashMap<>();
    static final Set<MethodSymbol> genFamilies = new HashSet<>();
    static Set<MethodSymbol> tops(MethodSymbol m) {
      if (sleeps(m)) return Set.of(m); // a Scanner is an Iterator, but other iterators do not wait
      return family.computeIfAbsent(m, k -> {
        Set<MethodSymbol> r = new LinkedHashSet<>(); r.add(m);
        if (!m.isStatic() && !m.isConstructor() && (m.flags() & Flags.PRIVATE) == 0 && m.owner instanceof ClassSymbol c)
          for (Type s : types.closure(c.type)) if (s.tsym != c) for (Symbol x : s.tsym.members().getSymbolsByName(m.name))
            if (x instanceof MethodSymbol y && !y.isStatic() && (m.overrides(y, c, types, false) || (m.flags() & Flags.BRIDGE) != 0 && mn(y).equals(mn(m)))) r.add(y);
        return r;
      });
    }
    static boolean objectMethod(MethodSymbol m) { for (var t : tops(m)) if (t.owner == syms.objectType.tsym || t.owner.flatName().toString().equals("java.lang.Comparable")) return true; return false; }
    static boolean isGen(MethodSymbol m) { for (var t : tops(base(m))) if (genFamilies.contains(t)) return true; return false; }
    static void mark(MethodSymbol m) { genFamilies.addAll(tops(m)); }
    static void run() {
      for (var m : Reach.reached) if ((all || isLearner(m.owner)) && !objectMethod(m) && !m.name.toString().equals("<clinit>")) mark(m);
      for (var cs : Reach.calls.values()) for (var c : cs) if (sleeps(c)) mark(c);
      boolean again = true;
      while (again) {
        int before = genFamilies.size();
        for (var e : Reach.samImpl.entrySet()) for (var i : e.getValue()) if (isGen(i)) mark(e.getKey());
        for (var m : Reach.reached) {
          if (isGen(m)) { mark(m); continue; }
          if (objectMethod(m)) continue;
          for (var c : Reach.calls.getOrDefault(m, Set.of())) if (isGen(c)) { mark(m); break; }
        }
        again = genFamilies.size() != before;
      }
      for (var m : Reach.reached) if (isGen(m)) gen.add(m);
      Quick.run();
    }
  }

  /**
   * Learner methods that surely end soon: no recursion, no waiting, at most one level of counting loops.
   * While nobody steps and there are no breakpoints they run in their plain version, which is much faster.
   */
  static class Quick {
    static final int NEVER = 9;
    static final Map<MethodSymbol, Integer> cost = new HashMap<>();
    static final Map<MethodSymbol, List<MethodSymbol>> members = new HashMap<>();
    static void run() { cost.clear(); members.clear(); for (var m : Reach.reached) for (var t : Colors.tops(m)) members.computeIfAbsent(t, k -> new ArrayList<>()).add(m); }
    static boolean quick(MethodSymbol m) { return source(m.owner) && all(m) <= 1; }
    /** the most expensive of all methods that a call may reach */
    static int all(MethodSymbol m) {
      if (sleeps(m) || Reach.samImpl.containsKey(m)) return NEVER;
      if (!Colors.isGen(m)) return 0;
      int c = -1; for (var x : members.getOrDefault(m, List.of())) c = Math.max(c, one(x)); return c < 0 ? NEVER : c;
    }
    static int one(MethodSymbol m) {
      Integer known = cost.get(m); if (known != null) return known;
      JCMethodDecl d = methods.get(m); if (!isLearner(m.owner) || d == null) return NEVER;
      if (d.body == null) return 0;
      cost.put(m, NEVER); // while it is being looked at: a recursive method
      var s = new com.sun.tools.javac.tree.TreeScanner() {
        int depth, max;
        void take(int c) { max = Math.max(max, c >= NEVER ? NEVER : c == 0 ? 0 : c + depth); }
        @Override public void visitWhileLoop(JCWhileLoop t) { max = NEVER; }
        @Override public void visitDoLoop(JCDoWhileLoop t) { max = NEVER; }
        @Override public void visitForLoop(JCForLoop t) {
          boolean each = t.cond instanceof JCMethodInvocation i && TreeInfo.symbol(i.meth).name.contentEquals("hasNext");
          if (t.cond == null || t.step.isEmpty() && !each) { max = NEVER; return; }
          depth++; max = Math.max(max, depth); super.visitForLoop(t); depth--;
        }
        @Override public void visitClassDef(JCClassDecl t) { }
        @Override public void visitApply(JCMethodInvocation t) { if (TreeInfo.symbol(t.meth) instanceof MethodSymbol x && !(x instanceof DynamicMethodSymbol)) take(all(base(x))); super.visitApply(t); }
        @Override public void visitNewClass(JCNewClass t) { take(all(base((MethodSymbol) t.constructor))); super.visitNewClass(t); }
      };
      s.scan(d.body);
      if (m.isConstructor()) for (JCTree x : classes.get(m.owner).defs) if (x instanceof JCVariableDecl v && !v.sym.isStatic() || x instanceof JCBlock b && (b.flags & Flags.STATIC) == 0) s.scan(x);
      int c = s.max > 1 ? NEVER : s.max; cost.put(m, c); return c;
    }
  }

  // ---------------------------------------------------------------- output
  static final Set<ClassSymbol> emitted = new HashSet<>();
  /** What reflection tells about a class: modifiers, the class around it, fields and getters/setters with their types. */
  static void meta(ClassSymbol c, String n) {
    List<String> fs = new ArrayList<>(), ms = new ArrayList<>();
    for (JCTree d : classes.get(c).defs) {
      if (d instanceof JCVariableDecl v && (v.sym.flags() & Flags.SYNTHETIC) == 0) fs.add("[" + str(v.name.toString()) + "," + str(fn(v.sym)) + "," + (v.sym.flags() & 0xfff) + "," + reflectedType(v.sym.type) + "]");
      if (d instanceof JCMethodDecl m && !m.sym.isConstructor() && (m.sym.flags() & Flags.BRIDGE) == 0 && Reach.reached.contains(m.sym) && Reach.reflectedMethod(m.sym)) {
        List<String> ps = new ArrayList<>(); for (Type p : m.sym.type.getParameterTypes()) ps.add(reflectedType(p));
        ms.add("[" + str(m.name.toString()) + "," + str(mn(m.sym)) + "," + (m.sym.flags() & 0xfff) + "," + reflectedType(m.sym.type.getReturnType()) + ",[" + String.join(",", ps) + "]]");
      }
    }
    Symbol o = c.owner; while (o != null && o.kind != Kinds.Kind.TYP && o.kind != Kinds.Kind.PCK) o = o.owner;
    out.append(n).append(".$meta=()=>({mods:").append(c.flags() & 0xfff).append(",enclosing:").append(o instanceof ClassSymbol e && Reach.live.contains(e) ? cn(e) : "null").append(",fields:[").append(String.join(",", fs)).append("],methods:[").append(String.join(",", ms)).append("]});\n");
  }
  static String arrayName(Type t) {
    if (t.hasTag(TypeTag.ARRAY)) return arrayName(types.elemtype(t)) + "[]";
    Type e = types.erasure(t); return e.tsym instanceof ClassSymbol c && !e.isPrimitiveOrVoid() ? c.flatName().toString() : e.toString();
  }
  static String reflectedType(Type t) {
    if (t.hasTag(TypeTag.ARRAY)) { Type e = types.elemtype(t); return e.isParameterized() ? "$garr(" + reflectedType(e) + ")" : "$classOf(" + str(arrayName(t)) + ")"; }
    if (t.isPrimitiveOrVoid()) return "$classOf(" + str(t.toString()) + ")";
    if (!t.hasTag(TypeTag.CLASS)) return "$classOf(java_lang_Object)";
    String raw = "$byName(" + str(((ClassSymbol) t.tsym).flatName().toString()) + ")";
    if (t.getTypeArguments().isEmpty()) return raw;
    List<String> as = new ArrayList<>(); for (Type a : t.getTypeArguments()) as.add(reflectedType(a)); return "$ptype(" + raw + ",[" + String.join(",", as) + "])";
  }
  static boolean hasInit(ClassSymbol c) {
    if (!source(c)) return false;
    if (!c.isInterface() && types.supertype(c.type).hasTag(TypeTag.CLASS) && hasInit((ClassSymbol) types.supertype(c.type).tsym)) return true;
    for (JCTree d : classes.get(c).defs) {
      if (d instanceof JCBlock b && (b.flags & Flags.STATIC) != 0) return true;
      if (d instanceof JCVariableDecl v && v.sym.isStatic() && v.init != null && v.sym.getConstValue() == null) return true;
    }
    return false;
  }
  static void emitAll() {
    for (var c : Reach.live) emitClass(c);
    for (Symbol i : Reach.lambdaIfaces) {
      MethodSymbol sam = (MethodSymbol) types.findDescriptorSymbol((TypeSymbol) i); String n = mn(sam); int k = sam.externalType(types).getParameterTypes().size();
      String ps = "a,b,c,d,e,f0".substring(0, Math.max(0, k * 2 - 1));
      out.append("class $L_" + cn(i) + " extends java_lang_Object{constructor(f,g){super();this.f=f;this.g=g}" + n + "(" + ps + "){return this.f(" + ps + ")}");
      if (Colors.isGen(sam)) out.append(n + "$$g(" + ps + "){return this.g(" + ps + ")}");
      out.append("}\n$iface($L_" + cn(i) + ",\"" + i.flatName() + "$$Lambda\",[" + cn(i) + "]);\n");
    }
    out.append("export {$D");
    for (var c : Reach.live) if (isLearner(c) || entryNames.contains(c.flatName().toString()) || c.flatName().toString().startsWith("spike.")) out.append("," + cn(c));
    out.append("};\n");
  }
  static void emitClass(ClassSymbol c) {
    if (!source(c) || !emitted.add(c)) return;
    Type sup = types.supertype(c.type);
    if (sup.hasTag(TypeTag.CLASS)) emitClass((ClassSymbol) sup.tsym);
    List<String> ifs = new ArrayList<>();
    for (Type i : types.interfaces(c.type)) { emitClass((ClassSymbol) i.tsym); ifs.add(cn(i.tsym)); }
    String n = cn(c); JCClassDecl d = classes.get(c);
    boolean iface = c.isInterface();
    out.append("class ").append(n).append(" extends ").append(iface ? "java_lang_Object" : cn(sup.tsym)).append("{\n");
    if (!iface) {
      // ObjectInputStream allocates without running constructors or field initializers.
      List<String> transientFields = new ArrayList<>();
      for (JCTree t : d.defs) if (t instanceof JCVariableDecl v && !v.sym.isStatic() && (v.sym.flags() & Flags.TRANSIENT) != 0)
        transientFields.add(str(fn(v.sym)) + ":" + zero(v.sym.type));
      if (!transientFields.isEmpty())
        out.append("static $transient={...super.$transient,").append(String.join(",", transientFields)).append("};\n");
      out.append("constructor(){super();");
      for (JCTree t : d.defs) if (t instanceof JCVariableDecl v && !v.sym.isStatic()) out.append("this.").append(fn(v.sym)).append("=").append(zero(v.sym.type)).append(";");
      out.append("}\n");
    }
    for (JCTree t : d.defs) if (t instanceof JCVariableDecl v && v.sym.isStatic()) {
      Object k = v.sym.getConstValue();
      out.append("static ").append(fn(v.sym)).append("=").append(k != null ? lit(v.sym.type, k) : zero(v.sym.type)).append(";\n");
    }
    for (JCTree t : d.defs) if (t instanceof JCMethodDecl m && Reach.reached.contains(m.sym)) {
      if (m.body == null) { if ((m.sym.flags() & Flags.NATIVE) != 0) out.append(m.sym.isStatic() ? "static " : "").append(mn(m.sym)).append("(...a){return $N[\"").append(c.flatName()).append(".").append(m.name).append("\"].apply(this,a)}\n"); continue; }
      if (selfBridge(m)) continue;
      new Gen(c, m, false).method();
      if (Colors.gen.contains(m.sym)) new Gen(c, m, true).method();
    }
    out.append("}\n");
    out.append("$iface(").append(n).append(",\"").append(c.flatName()).append("\",[").append(String.join(",", ifs)).append("],").append(iface).append(");\n");
    if (Reach.fieldLookup() || Reach.methodLookup() && Reach.reflected(c)) meta(c, n);
    if (hasInit(c)) {
      out.append("let $i_" + n + "=false;function $c_" + n + "(){$i_" + n + "=true;");
      if (!iface && sup.hasTag(TypeTag.CLASS) && hasInit((ClassSymbol) sup.tsym)) out.append("if(!$i_" + cn(sup.tsym) + ")$c_" + cn(sup.tsym) + "();");
      Gen g = new Gen(c, null, false);
      for (JCTree t : d.defs) {
        if (t instanceof JCVariableDecl v && v.sym.isStatic() && v.init != null && v.sym.getConstValue() == null) g.line(n + "." + fn(v.sym) + "=" + g.ex(v.init, v.sym.type) + ";");
        else if (t instanceof JCBlock b && (b.flags & Flags.STATIC) != 0) g.stat(b);
      }
      out.append(g.decls()).append(g.b).append("}\n");
      out.append(n + ".$clinit=()=>{if(!$i_" + n + ")$c_" + n + "()};\n");
    }
  }
  /** A bridge that differs only in its return type would call itself: names carry no return type. */
  static boolean selfBridge(JCMethodDecl m) {
    if ((m.sym.flags() & Flags.BRIDGE) == 0) return false;
    for (Symbol x : m.sym.owner.members().getSymbolsByName(m.name)) if (x != m.sym && x instanceof MethodSymbol y && mn(y).equals(mn(m.sym))) return true;
    JCTree s = m.body.stats.head; JCExpression e = s instanceof JCReturn r ? r.expr : ((JCExpressionStatement) s).expr;
    while (e instanceof JCTypeCast k) e = k.expr;
    return e instanceof JCMethodInvocation i && TreeInfo.symbol(i.meth) instanceof MethodSymbol y && mn(y).equals(mn(m.sym));
  }
  static String fileName(String path) { return path.substring(path.lastIndexOf('/') + 1); }
  static String zero(Type t) { return switch (t.getTag()) { case LONG -> "0n"; case BOOLEAN -> "false"; case CLASS, ARRAY, TYPEVAR, BOT -> "null"; default -> "0"; }; }
  static String lit(Type t, Object v) {
    if (v == null) return "null";
    if (v instanceof String s) return str(s);
    return switch (t.getTag()) {
      case BOOLEAN -> v instanceof Boolean b ? b.toString() : ((Number) v).intValue() != 0 ? "true" : "false";
      case LONG -> neg(((Number) v).longValue() + "n");
      case DOUBLE, FLOAT -> { double d = ((Number) v).doubleValue(); yield Double.isNaN(d) ? "NaN" : d == Double.POSITIVE_INFINITY ? "Infinity" : d == Double.NEGATIVE_INFINITY ? "(-Infinity)" : d == Math.rint(d) && Math.abs(d) < 1e15 && !(d == 0 && 1 / d < 0) ? neg((long) d + "") : neg(print.apply(d)); }
      default -> v instanceof Character ch ? "" + (int) ch : neg(((Number) v).intValue() + "");
    };
  }
  static String neg(String s) { return s.startsWith("-") ? "(" + s + ")" : s; }
  static String str(String s) {
    StringBuilder b = new StringBuilder("\"");
    for (char ch : s.toCharArray()) { if (ch == '"' || ch == '\\') b.append('\\').append(ch); else if (ch < 32 || ch > 126) b.append("\\u").append(Integer.toHexString(0x10000 | ch), 1, 5); else b.append(ch); }
    return b.append('"').toString();
  }

  // ---------------------------------------------------------------- method bodies
  static class Gen {
    final ClassSymbol cls; final JCMethodDecl m; final boolean g; final boolean user; final boolean dbg;
    final StringBuilder b = new StringBuilder();
    final Map<Symbol, String> names = new HashMap<>(); final Set<String> used = new LinkedHashSet<>(); final List<String> locals = new ArrayList<>();
    final Map<String, String> shown = new LinkedHashMap<>(); final Map<String, String> shownTypes = new HashMap<>();
    int tmp; int fnDepth;
    Gen(ClassSymbol cls, JCMethodDecl m, boolean g) { this.cls = cls; this.m = m; this.g = g; this.user = isLearner(cls); this.dbg = g && user; }
    void line(String s) { b.append(s).append('\n'); }
    String decls() { return locals.isEmpty() ? "" : "let " + String.join(",", locals) + ";"; }
    static final Set<String> RESERVED = Set.of("in", "function", "let", "var", "arguments", "eval", "delete", "typeof", "with", "export", "debugger", "await", "async", "yield", "of", "const", "this", "class", "undefined", "NaN", "Infinity", "Math", "Object", "Number", "String", "BigInt", "Array", "a$");
    String local(Symbol v, boolean declare) {
      String n = names.get(v);
      if (n == null) {
        n = v.name.toString(); if (n.isEmpty()) n = "_u"; if (RESERVED.contains(n) || n.startsWith("$") || Character.isUpperCase(n.charAt(0))) n = n + "_";
        String base = n; for (int i = 1; !used.add(n); i++) n = base + "$" + i;
        names.put(v, n); if (declare) locals.add(n);
        if ((v.flags() & Flags.SYNTHETIC) == 0 && !v.name.toString().contains("$")) { shown.put(n, v.name.toString()); if (v.type.isPrimitive()) shownTypes.put(n, ",\"" + v.type + "\""); }
      }
      return n;
    }
    String temp() { String n = "$t" + tmp++; locals.add(n); return n; }
    int lineNo(JCTree t) { return units.get(cls).lineMap == null || t.pos < 0 ? 0 : (int) units.get(cls).lineMap.getLineNumber(t.pos); }

    void method() {
      List<String> ps = new ArrayList<>();
      if (m.sym.isConstructor()) for (var p : m.sym.extraParams) ps.add(local(p, false));
      for (var p : m.params) if (!names.containsKey(p.sym)) ps.add(local(p.sym, false));
      if (m.sym.isConstructor()) for (var p : m.sym.capturedLocals) if (!names.containsKey(p)) ps.add(local(p, false));
      for (var s : m.body.stats) stat(s);
      if (m.sym.isConstructor()) line("return this;");
      out.append(m.sym.isStatic() ? "static " : "").append(g ? "*" : "").append(mn(m.sym)).append(g ? "$$g" : "").append("(").append(String.join(",", ps)).append("){");
      out.append(decls());
      if (dbg) {
        StringBuilder sc = new StringBuilder();
        for (var e : shown.entrySet()) sc.append(sc.length() > 0 ? "," : "").append(str(e.getValue())).append(":[()=>").append(e.getKey()).append(",v=>").append(e.getKey()).append("=v").append(shownTypes.getOrDefault(e.getKey(), "")).append("]");
        String name = m.name.toString();
        out.append("const $f=$D.enter(" + str(cls.className().toString() + "." + (m.sym.isConstructor() ? "<init>" : name)) + "," + str(fileName(units.get(cls).sourcefile.getName())) + "," + (m.sym.isStatic() ? "null" : "this") + ",()=>({" + sc + "}));" + (m.sym.isConstructor() && lineNo(m) > 0 ? "$f.line=" + lineNo(m) + ";" : "") + "try{\n");
      }
      boolean marks = user && !g; // for the line numbers of exceptions
      if (marks) out.append("/*@m " + cls.className() + "." + (m.sym.isConstructor() ? "<init>" : m.name) + " " + fileName(units.get(cls).sourcefile.getName()) + "*/\n");
      out.append(b);
      if (marks) out.append("/*@end*/");
      if (dbg) out.append("}catch($x){throw $D.fail($x)}finally{$D.leave($f)}");
      out.append("}\n");
    }

    // ---- statements
    void stat(JCTree s) {
      if (dbg && !(s instanceof JCBlock) && !(s instanceof JCSkip) && !(s instanceof JCLabeledStatement) && !(s instanceof JCVariableDecl v && v.init == null) && lineNo(s) > 0 && !superCall(s)) {
        int l = lineNo(s); line("$f.line=" + l + ";if($D.watch&&--$D.left<0&&$D.stop($f))yield $f;");
      }
      if (user && !g && lineNo(s) > 0 && !(s instanceof JCBlock) && !labeled) line("/*@" + lineNo(s) + "*/");
      switch (s) {
        case JCBlock x -> { line("{"); for (var y : x.stats) stat(y); line("}"); }
        case JCExpressionStatement x -> {
          if (superCall(x)) { ctorCall((JCMethodInvocation) x.expr); return; }
          line(discard(x.expr) + ";");
        }
        case JCVariableDecl v -> { String n = local(v.sym, true); line(n + "=" + (v.init == null ? zero(v.type) : ex(v.init, v.sym.type)) + ";"); }
        case JCReturn r -> line(r.expr == null ? (m != null && m.sym.isConstructor() ? "return this;" : "return;") : "return " + ex(r.expr, m.sym.externalType(types).getReturnType()) + ";");
        case JCIf i -> { line("if(" + ex(i.cond) + ")"); body(i.thenpart); if (i.elsepart != null) { line("else "); body(i.elsepart); } }
        case JCWhileLoop w -> { line(lab(w) + "while(" + ex(w.cond) + ")"); loop(w.body); }
        case JCDoWhileLoop w -> { line(lab(w) + "do"); loop(w.body); line("while(" + ex(w.cond) + ");"); }
        case JCForLoop f -> {
          for (var i : f.init) stat(i);
          StringBuilder st = new StringBuilder(); for (var x : f.step) st.append(st.length() > 0 ? "," : "").append(discard(x.expr));
          line(lab(f) + "for(;" + (f.cond == null ? "" : ex(f.cond)) + ";" + st + ")"); loop(f.body);
        }
        case JCLabeledStatement l -> {
          if (l.body instanceof JCForLoop f) { for (var i : f.init) stat(i); }
          line(l.label + "$:"); boolean chk = dbg && !(l.body instanceof JCBlock); if (chk) labeled = true; stat0(l.body); }
        case JCBreak k -> line(k.label == null ? "break;" : "break " + k.label + "$;");
        case JCContinue k -> line(goOn.containsKey(k.target) ? "continue " + goOn.get(k.target) + ";" : k.label == null ? "continue;" : "continue " + k.label + "$;");
        case JCThrow t -> line("throw $npe(" + ex(t.expr) + ");");
        case JCSynchronized y -> { line(ex(y.lock) + ";"); stat(y.body); }
        case JCTry t -> tr(t);
        case JCSwitch w -> sw(w, w.selector, w.cases);
        case JCYield y -> line("return " + ex(y.value, yieldType) + ";");
        case JCSkip k -> line(";");
        case JCClassDecl c -> { }
        case JCAssert a -> { }
        default -> throw new IllegalStateException(s.getClass() + " " + s);
      }
    }
    boolean labeled;
    void stat0(JCTree s) { switch (s) { case JCWhileLoop w -> { line(lab(w) + "while(" + ex(w.cond) + ")"); loop(w.body); }
      case JCForLoop f -> { StringBuilder st = new StringBuilder(); for (var x : f.step) st.append(st.length() > 0 ? "," : "").append(discard(x.expr)); line(lab(f) + "for(;" + (f.cond == null ? "" : ex(f.cond)) + ";" + st + ")"); loop(f.body); }
      case JCDoWhileLoop w -> { line(lab(w) + "do"); loop(w.body); line("while(" + ex(w.cond) + ");"); }
      default -> { line("{"); stat(s); line("}"); } } }
    void body(JCTree s) { if (s instanceof JCBlock) stat(s); else { line("{"); stat(s); line("}"); } }
    /** Learner loops count down a budget, so an endless loop can be stopped even in the fast version. */
    void loop(JCTree s) { line("{"); if (user && !g) line("if(--$D.fuel<0)$D.out();"); if (dbg && empty(s)) line("if($D.watch&&--$D.left<0&&$D.stop($f))yield $f;"); stat(s); line("}"); }
    /** An empty loop has no statement of its own to stop at. */
    static boolean empty(JCTree s) { return s instanceof JCSkip || s instanceof JCVariableDecl v && v.init == null || s instanceof JCBlock b && b.stats.stream().allMatch(Gen::empty); }
    static boolean superCall(JCTree s) { return s instanceof JCExpressionStatement x && x.expr instanceof JCMethodInvocation i && TreeInfo.symbol(i.meth) instanceof MethodSymbol m && m.isConstructor(); }
    void ctorCall(JCMethodInvocation i) {
      MethodSymbol k = base((MethodSymbol) TreeInfo.symbol(i.meth));
      boolean self = k.owner == cls;
      if (k.owner != syms.objectType.tsym && !(k.owner.flatName().toString().equals("java.lang.Record"))) line((self || source(k.owner) || true ? call("this", k, args(i.args, k)) : "") + ";");
      if (!self) for (JCTree d : classes.get(cls).defs) {
        if (d instanceof JCVariableDecl v && !v.sym.isStatic() && v.init != null) line("this." + fn(v.sym) + "=" + ex(v.init, v.sym.type) + ";");
        else if (d instanceof JCBlock x && (x.flags & Flags.STATIC) == 0) stat(x);
      }
    }
    void tr(JCTry t) {
      line("try"); stat(t.body);
      if (!t.catchers.isEmpty()) {
        String e = "$e" + tmp++; line("catch(" + e + "$){const " + e + "=$catch(" + e + "$);");
        boolean first = true;
        for (var c : t.catchers) {
          List<JCExpression> alts = c.param.vartype instanceof JCTypeUnion u ? new ArrayList<>(u.alternatives) : List.of(c.param.vartype);
          StringBuilder cond = new StringBuilder(); for (var a : alts) cond.append(cond.length() > 0 ? "||" : "").append(e + " instanceof " + cn(a.type.tsym));
          line((first ? "" : "else ") + "if(" + cond + "){" + local(c.param.sym, true) + "=" + e + ";"); stat(c.body); line("}"); first = false;
        }
        line("else throw " + e + ";}");
      }
      if (t.finalizer != null) { line("finally"); stat(t.finalizer); }
    }
    /** Labels for javac's own "continue": a pattern with a guard that is false continues its switch. */
    final Map<JCTree, String> goOn = new HashMap<>();
    static boolean restarts(JCTree t, boolean itself) {
      boolean[] found = {false};
      new com.sun.tools.javac.tree.TreeScanner() { @Override public void visitContinue(JCContinue k) { if (itself ? k.target == t : k.target instanceof JCSwitch || k.target instanceof JCSwitchExpression) found[0] = true; } }.scan(t);
      return found[0];
    }
    /** Inside such a switch, a loop around it needs a label too. */
    String lab(JCTree loop) { if (!restarts(loop, false)) return ""; String l = "$l" + tmp++; goOn.put(loop, l); return l + ":"; }
    void sw(JCTree tree, JCExpression sel, com.sun.tools.javac.util.List<JCCase> cases) {
      if (!restarts(tree, true)) { sw(sel, cases); return; }
      String l = "$l" + tmp++; goOn.put(tree, l); line(l + ":for(;;){"); sw(sel, cases); line("break;}");
    }
    void sw(JCExpression sel, com.sun.tools.javac.util.List<JCCase> cases) {
      boolean s = types.isSameType(sel.type, syms.stringType);
      line("switch(" + ex(sel) + "){");
      for (var c : cases) {
        for (var l : c.labels) if (l instanceof JCDefaultCaseLabel) line("default:"); else line("case " + ex(((JCConstantCaseLabel) l).expr) + ":");
        if (c.labels.isEmpty()) line("default:");
        for (var x : c.stats) stat(x);
        if (c.caseKind == com.sun.source.tree.CaseTree.CaseKind.RULE && c.completesNormally) line("break;");
      }
      line("}");
    }

    // ---- expressions
    Type yieldType;
    String discard(JCExpression e) {
      if (e instanceof JCUnary u && (u.getTag() == JCTree.Tag.POSTINC || u.getTag() == JCTree.Tag.POSTDEC)) return incdec(u.arg, u.getTag() == JCTree.Tag.POSTINC, false);
      return ex(e);
    }
    String ex(JCExpression e, Type to) { return conv(ex(e), e.type, to); }
    static int rank(TypeTag t) { return switch (t) { case BYTE, SHORT, CHAR, INT -> 0; case LONG -> 1; case FLOAT -> 2; case DOUBLE -> 3; default -> -1; }; }
    static String conv(String s, Type from, Type to) {
      if (to == null || from == null) return s;
      TypeTag f = from.getTag(), t = to.getTag();
      if (f == t || rank(f) < 0 || rank(t) < 0) return s;
      if (rank(f) == 0 && t == TypeTag.LONG) return digits(s) ? s + "n" : "BigInt(" + s + ")";
      if (f == TypeTag.LONG && rank(t) >= 2) return t == TypeTag.FLOAT ? "Math.fround(Number(" + s + "))" : "Number(" + s + ")";
      if (f == TypeTag.LONG) return narrow("Number(BigInt.asIntN(32," + s + "))", t);
      if (rank(f) >= 2 && t == TypeTag.LONG) return "$d2l(" + s + ")";
      if (rank(f) >= 2 && rank(t) == 0) return narrow("$d2i(" + s + ")", t);
      if (t == TypeTag.FLOAT) return "Math.fround(" + s + ")";
      if (rank(f) == 0 && rank(t) == 0) return t == TypeTag.INT || (f == TypeTag.BYTE && t == TypeTag.SHORT) ? s : narrow(s, t);
      return s;
    }
    static String narrow(String s, TypeTag t) { return switch (t) { case BYTE -> "(" + s + "<<24>>24)"; case SHORT -> "(" + s + "<<16>>16)"; case CHAR -> "(" + s + "&65535)"; default -> s; }; }
    /** Between boxed and primitive values, for method references. */
    String adapt(String s, Type from, Type to) {
      if (to.hasTag(TypeTag.VOID) || from.hasTag(TypeTag.VOID)) return s;
      if (from.isPrimitive() && !to.isPrimitive()) { Type u = types.unboxedType(to); if (u.hasTag(TypeTag.NONE)) u = from; return box(conv(s, from, u), u); }
      if (!from.isPrimitive() && to.isPrimitive()) { Type u = types.unboxedType(from); if (u.hasTag(TypeTag.NONE)) u = to; return conv("$unbox(" + s + ")", u, to); }
      return conv(s, from, to);
    }
    static String box(String s, Type p) { return switch (p.getTag()) { case DOUBLE -> "$boxD(" + s + ")"; case FLOAT -> "$boxF(" + s + ")"; case CHAR -> "$boxC(" + s + ")"; default -> s; }; }
    List<String> args(com.sun.tools.javac.util.List<JCExpression> as, MethodSymbol m) {
      List<String> r = new ArrayList<>(); var ps = m.externalType(types).getParameterTypes(); 
      for (var a : as) { r.add(ex(a, ps.head)); ps = ps.tail; }
      return r;
    }
    String call(String recv, MethodSymbol m, List<String> args) {
      boolean y = g && fnDepth == 0 && Colors.isGen(m) && (source(m.owner) || sleeps(m) || Reach.samImpl.containsKey(m) || m.owner.isInterface());
      String as = "(" + String.join(",", args) + ")";
      if (y && recv.length() + as.length() < 160 && !recv.contains("yield") && !as.contains("yield") && Quick.quick(m)) return "($D.fast?" + recv + "." + mn(m) + as + ":(yield* " + recv + "." + mn(m) + "$$g" + as + "))";
      return (y ? "(yield* " : "") + recv + "." + mn(m) + (y ? "$$g" : "") + as + (y ? ")" : "");
    }
    String cref(Symbol c) {
      if (c == cls || !hasInit((ClassSymbol) c)) return cn(c);
      if (cls.isSubClass(c, types) && !c.isInterface()) return cn(c);
      return "($i_" + cn(c) + "||$c_" + cn(c) + "()," + cn(c) + ")";
    }
    String ex(JCExpression e) {
      if (e.type != null && e.type.constValue() != null && !(e instanceof JCAssign)) return lit(e.type, e.type.constValue());
      return switch (e) {
        case JCParens p -> "(" + ex(p.expr) + ")";
        case JCLiteral l -> lit(l.type, l.value);
        case JCIdent i -> ident(i);
        case JCFieldAccess f -> select(f);
        case JCMethodInvocation i -> apply(i);
        case JCNewClass n -> newClass(n);
        case JCNewArray n -> newArray(n);
        case JCArrayAccess a -> { String[] p = arr(a); yield p[0] + "[" + p[1] + "]"; }
        case JCAssign a -> assign(a);
        case JCAssignOp a -> assignOp(a);
        case JCUnary u -> unary(u);
        case JCBinary x -> binary(x);
        case JCConditional c -> "(" + ex(c.cond) + "?" + ex(c.truepart, c.type) + ":" + ex(c.falsepart, c.type) + ")";
        case JCTypeCast c -> cast(c);
        case JCInstanceOf i -> test(ex((JCExpression) i.expr), i.pattern.type);
        case LetExpr l -> let(l);
        case JCSwitchExpression s -> swx(s);
        default -> throw new IllegalStateException(e.getClass() + " " + e);
      };
    }
    String swx(JCSwitchExpression s) {
      Gen in = this; int at = b.length(); Type oy = yieldType; yieldType = s.type;
      boolean fn = m != null; 
      sw(s, s.selector, s.cases); String body = b.substring(at); b.setLength(at); yieldType = oy;
      boolean y = g && fnDepth == 0 && body.contains("yield");
      return y ? "(yield* (function*(){" + body + "}).call(this))" : "(()=>{" + body + "})()";
    }
    String let(LetExpr l) {
      List<String> parts = new ArrayList<>(); boolean simple = true;
      for (var s : l.defs) if (!(s instanceof JCVariableDecl) && !(s instanceof JCExpressionStatement)) simple = false;
      if (simple) {
        for (var s : l.defs) if (s instanceof JCVariableDecl v) { String n = local(v.sym, true); parts.add(n + "=" + (v.init == null ? zero(v.type) : ex(v.init, v.sym.type))); } else parts.add(discard(((JCExpressionStatement) s).expr));
        parts.add(ex(l.expr)); return "(" + String.join(",", parts) + ")";
      }
      int at = b.length(); for (var s : l.defs) { if (s instanceof JCVariableDecl || s instanceof JCExpressionStatement || !dbg) stat(s); else stat(s); }
      line("return " + ex(l.expr) + ";"); String body = b.substring(at); b.setLength(at);
      return g && fnDepth == 0 && body.contains("yield") ? "(yield* (function*(){" + body + "}).call(this))" : "(()=>{" + body + "})()";
    }
    String ident(JCIdent i) {
      if (i.name == i.name.table.names._this || i.name == i.name.table.names._super) return "this";
      if (i.sym instanceof VarSymbol v && v.owner.kind == Kinds.Kind.TYP) return (v.isStatic() ? cref(v.owner) : "this") + "." + fn(v);
      if (i.sym instanceof ClassSymbol c) return cn(c);
      return local(i.sym, true);
    }
    String select(JCFieldAccess f) {
      if (f.name == f.name.table.names._class) return "$classOf(" + tref(f.selected.type) + ")";
      if (f.name == f.name.table.names._this) return "this";
      if (f.sym instanceof VarSymbol v) {
        if (v == syms.lengthVar) return ex(f.selected) + ".length";
        if (v.isStatic()) return cref(v.owner) + "." + fn(v);
        return ex(f.selected) + "." + fn(v);
      }
      return cn(f.sym);
    }
    static String tref(Type t) {
      t = types.erasure(t);
      if (t.isPrimitiveOrVoid()) return str(t.toString());
      if (t.hasTag(TypeTag.ARRAY)) return str(t.toString());
      return cn(t.tsym);
    }
    String apply(JCMethodInvocation t) {
      Symbol s = TreeInfo.symbol(t.meth);
      if (s instanceof DynamicMethodSymbol d) return dynamic(t, d);
      MethodSymbol m = base((MethodSymbol) s);
      if (t.meth instanceof JCFieldAccess f && f.selected.type.hasTag(TypeTag.ARRAY)) { if (m.name.toString().equals("clone")) return ex(f.selected) + ".slice()"; }
      List<String> as = args(t.args, m);
      if (m.owner == syms.objectType.tsym && m.name.toString().equals("getClass")) {
        if (t.meth instanceof JCFieldAccess f) return "$getClass(" + ex(f.selected) + ")";
        if (t.meth instanceof JCIdent) return "$getClass(this)";
      }
      if (m.isStatic()) return call(cref(m.owner), m, as);
      if (t.meth instanceof JCIdent) return call("this", m, as);
      JCFieldAccess f = (JCFieldAccess) t.meth; 
      if (isSuper(f.selected)) {
        Symbol o = m.owner; as.add(0, "this"); boolean y = g && fnDepth == 0 && Colors.isGen(m) && source(m.owner);
        String c = cn(f.selected.type.tsym.isInterface() ? f.selected.type.tsym : types.supertype(cls.type).tsym);
        if (o.isInterface()) c = cn(o);
        return (y ? "(yield* " : "") + c + ".prototype." + mn(m) + (y ? "$$g" : "") + ".call(" + String.join(",", as) + ")" + (y ? ")" : "");
      }
      return call(recv(f.selected), m, as);
    }
    String recv(JCExpression e) { String s = ex(e); return digits(s) ? "(" + s + ")" : s.startsWith("\"") || simple(s) || s.startsWith("(") ? s : "(" + s + ")"; }
    String dynamic(JCMethodInvocation t, DynamicMethodSymbol d) {
      String bo = d.bsm.owner.flatName().toString();
      List<String> as = new ArrayList<>(); var pts = d.type.getParameterTypes(); for (var a : t.args) { as.add(ex(a, pts.head)); pts = pts.tail; }
      if (bo.equals("java.lang.runtime.ObjectMethods")) {
        List<String> fs = new ArrayList<>(); for (JCTree x : classes.get(cls).defs) if (x instanceof JCVariableDecl v && !v.sym.isStatic()) fs.add("[" + str(v.name.toString()) + "," + str(fn(v.sym)) + "," + str(tn(v.sym.type)) + "]");
        return "$record_" + d.name + "(" + String.join(",", as) + ",[" + String.join(",", fs) + "]," + str(cls.name.toString()) + "," + cn(cls) + ")";
      }
      if (bo.equals("java.lang.runtime.SwitchBootstraps")) {
        List<String> ls = new ArrayList<>();
        for (var a : d.staticArgs) ls.add(a instanceof Type ty ? tref(ty) : a instanceof LoadableConstant k && k.toString() != null ? label(a) : "null");
        return "$" + d.name + "(" + String.join(",", as) + ",[" + String.join(",", ls) + "])";
      }
      Indy i = indy(t);
      if (i == null) throw new IllegalStateException("indy " + d.bsm.owner + " " + t);
      // captured values are evaluated once, when the lambda is created
      int k = i.samErased.getParameterTypes().size(); List<String> ps = new ArrayList<>(); for (int j = 0; j < k; j++) ps.add("a" + j + "$");
      List<String> caps = new ArrayList<>(); for (int j = 0; j < as.size(); j++) caps.add("c" + j + "$");
      boolean gs = Colors.isGen(i.sam);
      String fast = lam(i, caps, ps, false), slow = !gs ? "null" : Colors.isGen(i.impl) && source(i.impl.owner) ? "function*(" + String.join(",", ps) + "){" + lam(i, caps, ps, true) + "}" : "function*(" + String.join(",", ps) + "){" + lam(i, caps, ps, false) + "}";
      String mk = "new $L_" + cn(i.iface.tsym) + "((" + String.join(",", ps) + ")=>{" + fast + "}," + slow + ")";
      return as.isEmpty() ? mk : "((" + String.join(",", caps) + ")=>" + mk + ")(" + String.join(",", as) + ")";
    }
    String label(Object a) {
      try { var df = a.getClass().getDeclaredField("data"); df.setAccessible(true); Object o = df.get(a); return o instanceof String q ? str(q) : String.valueOf(o); }
      catch (Exception x) { warnings.add("label " + a.getClass() + " " + a); return str(a.toString()); }
    }
    String lam(Indy i, List<String> caps, List<String> ps, boolean gen) {
      List<Type> from = new ArrayList<>(); List<String> vals = new ArrayList<>(caps);
      MethodSymbol im = i.impl; Type mt = im.externalType(types);
      var inst = i.inst.getParameterTypes(); for (int j = 0; j < caps.size(); j++) from.add(null);
      for (String p : ps) { vals.add(p); from.add(inst.head); inst = inst.tail; }
      String recv; String pre = ""; 
      if (im.isStatic()) recv = lref(im.owner); else if (im.isConstructor()) { recv = "new " + lref(im.owner) + "()"; }
      else { Type f0 = from.remove(0); recv = vals.remove(0); if (f0 != null && f0.isPrimitive()) recv = box(recv, f0); }
      List<String> as = new ArrayList<>(); var ts = mt.getParameterTypes();
      for (int j = 0; j < vals.size(); j++) { as.add(from.get(j) == null ? vals.get(j) : adapt(vals.get(j), from.get(j), ts.head)); ts = ts.tail; }
      Type ret = im.isConstructor() ? im.owner.type : mt.getReturnType();
      String c = (gen ? "(yield* " : "") + recv + "." + mn(im) + (gen ? "$$g" : "") + "(" + String.join(",", as) + ")" + (gen ? ")" : "");
      Type want = i.samErased.getReturnType(); if (want.hasTag(TypeTag.VOID)) return c;
      Type wi = i.inst.getReturnType();
      return "return " + adapt(c, ret, wi.hasTag(TypeTag.VOID) ? want : wi);
    }
    String lref(Symbol c) { return c == cls ? cn(c) : cref(c); }
    String newClass(JCNewClass n) {
      MethodSymbol k = base((MethodSymbol) n.constructor); String c = cref(n.type.tsym);
      List<String> as = args(n.args, k);
      return call("new " + (c.startsWith("(") ? c : c) + "()", k, as);
    }
    String newArray(JCNewArray n) {
      Type el = types.elemtype(n.type);
      if (n.elems != null) { List<String> v = new ArrayList<>(); for (var x : n.elems) v.add(ex(x, el)); return typed(el) == null ? "$arr([" + String.join(",", v) + "]," + tref(el) + ")" : typed(el) + ".of(" + String.join(",", v) + ")"; }
      if (n.dims.size() == 1) return typed(el) != null ? "new " + typed(el) + "($len(" + ex(n.dims.head) + "))" : "$newArr(" + ex(n.dims.head) + ")";
      List<String> ds = new ArrayList<>(); Type t = n.type; for (var x : n.dims) { ds.add(ex(x)); t = types.elemtype(t); }
      return "$multi([" + String.join(",", ds) + "]," + (typed(t) != null ? "k=>new " + typed(t) + "(k)" : "k=>$newArr(k)") + ")";
    }
    static String typed(Type t) { return switch (t.getTag()) { case INT -> "Int32Array"; case DOUBLE -> "Float64Array"; case FLOAT -> "Float32Array"; case BYTE -> "Int8Array"; case SHORT -> "Int16Array"; case CHAR -> "Uint16Array"; case LONG -> "BigInt64Array"; case BOOLEAN -> "$BoolArray"; default -> null; }; }
    static boolean pure(String s) { return path(s); }
    /** Array and index as strings that may be used twice; the first use evaluates and checks. */
    String[] arr(JCArrayAccess a) {
      String x = ex(a.indexed), i = ex(a.index);
      if (!pure(x)) { String t = temp(); x = "(" + t + "=" + x + ")"; return new String[] {x, "$ix(" + t + "," + i + ")", t}; }
      return new String[] {x, "$ix(" + x + "," + i + ")", x};
    }
    String assign(JCAssign a) {
      JCExpression l = TreeInfo.skipParens(a.lhs);
      return "(" + ex(l) + "=" + ex(a.rhs, l.type) + ")";
    }
    /** {prefix with side effects, reference usable twice} */
    String[] twice(JCExpression l) {
      l = TreeInfo.skipParens(l);
      if (l instanceof JCTypeCast c) return twice(c.expr);
      if (l instanceof JCArrayAccess a) { String x = temp(), i = temp(); return new String[] {x + "=" + ex(a.indexed) + "," + i + "=$ix(" + x + "," + ex(a.index) + "),", x + "[" + i + "]"}; }
      if (l instanceof JCFieldAccess f && f.sym instanceof VarSymbol v && !v.isStatic()) { String o = ex(f.selected); if (pure(o)) return new String[] {"", o + "." + fn(v)}; String t = temp(); return new String[] {t + "=" + o + ",", t + "." + fn(v)}; }
      return new String[] {"", ex(l)};
    }
    String incdec(JCExpression arg, boolean inc, boolean wantOld) {
      String[] p = twice(arg); Type t = arg.type; String o = inc ? "+" : "-";
      String nv = switch (t.getTag()) { case LONG -> "BigInt.asIntN(64," + p[1] + o + "1n)"; case INT -> p[1] + o + "1|0"; case DOUBLE -> p[1] + o + "1"; case FLOAT -> "Math.fround(" + p[1] + o + "1)"; default -> narrow("(" + p[1] + o + "1)", t.getTag()); };
      if (!wantOld) return "(" + p[0] + p[1] + "=" + nv + ")";
      String old = temp(); return "(" + p[0] + old + "=" + p[1] + "," + p[1] + "=" + nv + "," + old + ")";
    }
    String unary(JCUnary u) {
      TypeTag t = u.type.getTag(); 
      return switch (u.getTag()) {
        case NOT -> "!" + ex(u.arg);
        case NEG -> t == TypeTag.LONG ? "BigInt.asIntN(64,-" + ex(u.arg, u.type) + ")" : t == TypeTag.INT ? "(-" + ex(u.arg) + "|0)" : "(-" + ex(u.arg, u.type) + ")";
        case POS -> ex(u.arg, u.type);
        case COMPL -> "(~" + ex(u.arg, u.type) + ")";
        case PREINC -> incdec(u.arg, true, false); case PREDEC -> incdec(u.arg, false, false);
        case POSTINC -> incdec(u.arg, true, true); case POSTDEC -> incdec(u.arg, false, true);
        case NULLCHK -> "$nn(" + ex(u.arg) + ")";
        default -> throw new IllegalStateException(u.toString());
      };
    }
    String assignOp(JCAssignOp a) {
      String[] p = twice(a.lhs); Type l = a.lhs.type;
      if (a.operator.opcode == ByteCodes.string_add) return "(" + p[0] + p[1] + "=" + sconv(p[1], l) + "+" + sconv(ex(a.rhs), a.rhs.type) + ")";
      Type ot = a.operator.type.getParameterTypes().head, rt = a.operator.type.getParameterTypes().tail.head;
      return "(" + p[0] + p[1] + "=" + conv(op(a.getTag().noAssignOp(), conv(p[1], l, ot), ex(a.rhs, rt), ot, rt, a.rhs), a.operator.type.getReturnType(), l) + ")";
    }
    static String sconv(String s, Type t) {
      if (s.startsWith("\"")) return s;
      return switch (t.getTag()) { case CHAR -> "String.fromCharCode(" + s + ")"; case DOUBLE -> "$dstr(" + s + ")"; case FLOAT -> "$fstr(" + s + ")"; case INT, SHORT, BYTE, LONG, BOOLEAN, BOT -> "(" + s + ")"; default -> "$str(" + s + ")"; };
    }
    String binary(JCBinary x) {
      OperatorSymbol o = x.operator;
      if (o.opcode == ByteCodes.string_add) { String l = sconv(ex(x.lhs), x.lhs.type), r = sconv(ex(x.rhs), x.rhs.type); return "(" + (types.isSameType(x.lhs.type, syms.stringType) && l.startsWith("(\"") ? l : "\"\"+" + l) + "+" + r + ")"; }
      if (x.getTag() == JCTree.Tag.AND) return "(" + ex(x.lhs) + "&&" + ex(x.rhs) + ")";
      if (x.getTag() == JCTree.Tag.OR) return "(" + ex(x.lhs) + "||" + ex(x.rhs) + ")";
      Type lt = o.type.getParameterTypes().head, rt = o.type.getParameterTypes().tail.head;
      return op(x.getTag(), ex(x.lhs, lt), ex(x.rhs, rt), lt, rt, x.rhs);
    }
    String op(JCTree.Tag tag, String l, String r, Type t, Type rt, JCExpression rhs) {
      TypeTag k = t.getTag();
      switch (tag) {
        case EQ: return "(" + l + "===" + r + ")"; case NE: return "(" + l + "!==" + r + ")";
        case LT: return "(" + l + "<" + r + ")"; case GT: return "(" + l + ">" + r + ")"; case LE: return "(" + l + "<=" + r + ")"; case GE: return "(" + l + ">=" + r + ")";
        default:
      }
      String s = switch (tag) { case PLUS -> "+"; case MINUS -> "-"; case MUL -> "*"; case DIV -> "/"; case MOD -> "%"; case BITAND -> "&"; case BITOR -> "|"; case BITXOR -> "^"; case SL -> "<<"; case SR -> ">>"; case USR -> ">>>"; default -> throw new IllegalStateException("" + tag); };
      if (k == TypeTag.BOOLEAN) return tag == JCTree.Tag.BITXOR ? "(" + l + "!==" + r + ")" : "!!(" + l + s + r + ")";
      if (k == TypeTag.DOUBLE) return "(" + l + s + r + ")";
      if (k == TypeTag.FLOAT) return "Math.fround(" + l + s + r + ")";
      if (k == TypeTag.LONG) {
        boolean shift = tag == JCTree.Tag.SL || tag == JCTree.Tag.SR || tag == JCTree.Tag.USR;
        if (shift) { String n = rt.hasTag(TypeTag.LONG) ? "(" + r + "&63n)" : "BigInt(" + r + "&63)"; return tag == JCTree.Tag.USR ? "BigInt.asIntN(64,BigInt.asUintN(64," + l + ")>>" + n + ")" : tag == JCTree.Tag.SR ? "(" + l + ">>" + n + ")" : "BigInt.asIntN(64," + l + "<<" + n + ")"; }
        if (tag == JCTree.Tag.BITAND || tag == JCTree.Tag.BITOR || tag == JCTree.Tag.BITXOR) return "(" + l + s + r + ")";
        if (tag == JCTree.Tag.DIV || tag == JCTree.Tag.MOD) return "$l" + (tag == JCTree.Tag.DIV ? "div" : "rem") + "(" + l + "," + r + ")";
        return "BigInt.asIntN(64," + l + s + r + ")";
      }
      if (rt.hasTag(TypeTag.LONG)) r = "Number(" + r + "&63n)";
      return switch (tag) {
        case MUL -> "Math.imul(" + l + "," + r + ")";
        case DIV, MOD -> (digits(r) && r.charAt(0) != '0') ? "(" + l + s + r + "|0)" : "$" + (tag == JCTree.Tag.DIV ? "div" : "rem") + "(" + l + "," + r + ")";
        case USR -> "(" + l + ">>>" + r + "|0)";
        case PLUS, MINUS -> "(" + l + s + r + "|0)";
        default -> "(" + l + s + r + ")";
      };
    }
    String test(String s, Type t) {
      t = types.erasure(t);
      if (t.hasTag(TypeTag.ARRAY)) return "$isArr(" + s + "," + str(t.toString()) + ")";
      return "(" + s + "?.$t_" + cn(t.tsym) + "===true)";
    }
    String cast(JCTypeCast c) {
      Type to = c.type, from = c.expr.type; String s = ex(c.expr);
      if (to.isPrimitive() && from.isPrimitive()) return conv(s, from, to);
      if (!user || to.isPrimitive() || to.hasTag(TypeTag.ARRAY) || types.isSubtype(types.erasure(from), types.erasure(to))) return s;
      return "$cast(" + s + "," + cn(to.tsym) + ")";
    }
  }

  // regular expressions are too slow for this in the browser
  static boolean word(char c) { return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '_' || c == '$'; }
  static boolean digits(String s) { for (int i = 0; i < s.length(); i++) if (s.charAt(i) < '0' || s.charAt(i) > '9') return false; return !s.isEmpty(); }
  static boolean simple(String s) { for (int i = 0; i < s.length(); i++) if (!word(s.charAt(i)) && ".[]()\"".indexOf(s.charAt(i)) < 0) return false; return !s.isEmpty(); }
  /** name(._name)* */
  static boolean path(String s) {
    for (int i = 0; i < s.length(); i++) { char c = s.charAt(i); if (c == '.' ? i == 0 || i + 2 >= s.length() || s.charAt(i + 1) != '_' || !word(s.charAt(i + 2)) : !word(c)) return false; }
    return !s.isEmpty();
  }
  interface Found { void name(String name, int start, int end); }
  /** All names java_... in a text, whole words only. */
  static void jdkNames(String text, Found found) {
    for (int i = text.indexOf("java_"); i >= 0; ) {
      int e = i + 5;
      while (e < text.length() && word(text.charAt(e))) e++;
      if (i == 0 || !word(text.charAt(i - 1))) found.name(text.substring(i, e), i, e);
      i = text.indexOf("java_", e);
    }
  }
  /** Empty classes for the JDK classes the runtime has not got. */
  static String stubs(String rt) {
    var defined = new HashSet<String>(); var used = new TreeSet<String>();
    // A library may provide classes in java.* itself (for example a small AWT shim).
    // They are emitted below, so they must not also get an empty runtime stand-in.
    for (var c : Reach.live) if (source(c)) defined.add(cn(c));
    jdkNames(rt, (n, a, e) -> {
      if (e >= rt.length() || rt.charAt(e) != ' ' && rt.charAt(e) != '=') return;
      int i = a; while (i > 0 && (rt.charAt(i - 1) == ' ' || rt.charAt(i - 1) == '\t')) i--;
      if (i == 0 || rt.charAt(i - 1) == '\n' || rt.charAt(i - 1) == ',' || rt.startsWith("class ", a - 6) || rt.startsWith("const ", a - 6)) defined.add(n);
    });
    jdkNames(out.toString(), (n, a, e) -> { if (!defined.contains(n)) used.add(n); });
    StringBuilder b = new StringBuilder();
    for (String u : used) { b.append("const ").append(u).append("=$I(\"").append(u.replace('_', '.')).append("\");\n"); warnings.add("empty stand-in for " + u); }
    return b.toString();
  }
}
