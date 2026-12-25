package jaja.compiler;

import com.sun.tools.javac.code.Flags;
import com.sun.tools.javac.code.Kinds;
import com.sun.tools.javac.code.Symbol;
import com.sun.tools.javac.code.Symbol.ClassSymbol;
import com.sun.tools.javac.code.Symbol.MethodSymbol;
import com.sun.tools.javac.code.Symbol.VarSymbol;
import com.sun.tools.javac.code.Type;
import com.sun.tools.javac.code.TypeTag;
import com.sun.tools.javac.code.Types;
import com.sun.tools.javac.tree.JCTree;
import com.sun.tools.javac.tree.JCTree.JCBlock;
import com.sun.tools.javac.tree.JCTree.JCCase;
import com.sun.tools.javac.tree.JCTree.JCClassDecl;
import com.sun.tools.javac.tree.JCTree.JCCompilationUnit;
import com.sun.tools.javac.tree.JCTree.JCFieldAccess;
import com.sun.tools.javac.tree.JCTree.JCIdent;
import com.sun.tools.javac.tree.JCTree.JCMethodDecl;
import com.sun.tools.javac.tree.JCTree.JCNewClass;
import com.sun.tools.javac.tree.JCTree.JCStatement;
import com.sun.tools.javac.tree.JCTree.JCVariableDecl;
import com.sun.tools.javac.tree.TreeInfo;
import com.sun.tools.javac.tree.TreeScanner;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;

/** Answers questions of an editor about a file whose types are known: what can stand here, and what is this name. */
final class Look {
  /** Stands in the source where the learner is typing. */
  static final String HERE = "jaja$here";

  private final Types types;
  private final JCCompilationUnit unit;
  private final StringBuilder out = new StringBuilder();
  private final Set<String> seen = new LinkedHashSet<>();
  private ClassSymbol inside;

  private Look(Types types, JCCompilationUnit unit) {
    this.types = types;
    this.unit = unit;
  }

  /** The names that can stand at {@link #HERE}, as JSON, or null. */
  static String complete(Types types, JCCompilationUnit unit) {
    return new Look(types, unit).complete();
  }

  private String complete() {
    var path = new ArrayList<JCTree>();
    JCTree here = this.find(path);
    if (here == null) {
      return null;
    }
    for (JCTree t : path) {
      if (t instanceof JCClassDecl c && c.sym != null) {
        this.inside = c.sym;
      }
    }
    if (here instanceof JCMethodDecl) {
      return this.overridable();
    }
    if (here instanceof JCFieldAccess access) {
      Type type = access.selected.type;
      if (type == null || type.isErroneous() || type.hasTag(TypeTag.PACKAGE) || type.hasTag(TypeTag.VOID)) {
        return null;
      }
      Symbol symbol = TreeInfo.symbol(access.selected);
      boolean isStatic = symbol != null && symbol.kind == Kinds.Kind.TYP && !(access.selected instanceof JCIdent i && (i.name.contentEquals("super") || i.name.contentEquals("this")));
      this.out.append("{\"on\":").append(text(name(type))).append(",\"static\":").append(isStatic).append(",\"items\":[");
      if (type.hasTag(TypeTag.ARRAY)) {
        this.out.append("{\"name\":\"length\",\"kind\":\"field\",\"type\":\"int\",\"owner\":\"\",\"static\":false,\"params\":null}");
      } else if (!type.isPrimitive()) {
        this.members(type, m -> isStatic ? m.isStatic() : !(m instanceof ClassSymbol));
      }
      return this.out.append("]}").toString();
    }
    this.out.append("{\"on\":null,\"static\":false,\"items\":[");
    boolean isStatic = false;
    for (int i = path.size() - 1; i >= 0; i--) {
      JCTree t = path.get(i), child = i + 1 < path.size() ? path.get(i + 1) : here;
      switch (t) {
        case JCBlock b -> this.locals(b.stats, child);
        case JCCase c -> this.locals(c.stats, child);
        case JCTree.JCForLoop f -> this.locals(f.init, child);
        case JCTree.JCEnhancedForLoop f when child == f.body -> this.variable(f.var);
        case JCTree.JCLambda l -> l.params.forEach(this::variable);
        case JCTree.JCCatch c -> this.variable(c.param);
        case JCMethodDecl m -> {
          m.params.forEach(this::variable);
          isStatic = m.mods != null && (m.mods.flags & Flags.STATIC) != 0;
        }
        case JCClassDecl c when c.sym != null -> {
          boolean only = isStatic;
          this.members(c.sym.type, m -> !only || m.isStatic());
          isStatic = c.sym.isStatic();
        }
        default -> { }
      }
    }
    return this.out.append("]}").toString();
  }

  /** Between the members of a class: the methods it can replace. */
  private String overridable() {
    this.out.append("{\"on\":").append(text(this.inside == null ? "" : this.inside.name.toString())).append(",\"static\":false,\"items\":[");
    if (this.inside != null) {
      for (Type t : this.types.closure(this.inside.type)) {
        var own = new ArrayList<Symbol>();
        t.tsym.members().getSymbols().forEach(own::add);
        for (Symbol m : own.reversed()) {
          // a final method takes the name, too
          if (!(m instanceof MethodSymbol method) || m.isConstructor() || !this.canUse(m, (ClassSymbol) t.tsym) || !this.seen.add(m.name + "(" + this.types.erasure(m.type).getParameterTypes() + ")")
              || t.tsym == this.inside || m.name.toString().contains("$") || (m.flags() & (Flags.FINAL | Flags.STATIC | Flags.PRIVATE | Flags.SYNTHETIC)) != 0) {
            continue;
          }
          Type seenFrom = this.types.memberType(this.inside.type, method);
          this.item(m.name.toString(), "override", seenFrom.getReturnType(), this.parameters(method, seenFrom), ((ClassSymbol) t.tsym).className(), false);
          this.out.insert(this.out.length() - 1, ",\"access\":\"" + ((m.flags() & Flags.PROTECTED) != 0 ? "protected" : "public") + "\"");
        }
      }
    }
    return this.out.append("]}").toString();
  }

  /** The tree of the marked name, and what it is in. */
  private JCTree find(List<JCTree> path) {
    var finder = new TreeScanner() {
      final ArrayList<JCTree> open = new ArrayList<>();
      JCTree found;

      @Override public void scan(JCTree t) {
        if (t == null || this.found != null) {
          return;
        }
        if (t instanceof JCIdent i && i.name.contentEquals(HERE) || t instanceof JCFieldAccess a && a.name.contentEquals(HERE)
            || t instanceof JCMethodDecl m && m.name.contentEquals(HERE)) {
          this.found = t;
          path.addAll(this.open);
          return;
        }
        this.open.add(t);
        super.scan(t);
        this.open.removeLast();
      }

      @Override public void visitErroneous(JCTree.JCErroneous t) {
        if (t.errs != null) {
          t.errs.forEach(this::scan);
        }
      }
    };
    finder.scan(this.unit);
    return finder.found;
  }

  private void locals(List<? extends JCStatement> statements, JCTree until) {
    var found = new ArrayList<JCVariableDecl>();
    for (JCStatement s : statements) {
      if (s == until) {
        break;
      }
      if (s instanceof JCVariableDecl v) {
        found.add(v);
      }
    }
    found.reversed().forEach(this::variable);
  }

  private void variable(JCVariableDecl v) {
    if (v.name != null && !v.name.isEmpty() && !v.name.contentEquals(HERE) && !v.name.contentEquals("<error>") && this.seen.add(v.name.toString())) {
      this.item(v.name.toString(), "variable", v.type == null ? v.sym == null ? null : v.sym.type : v.type, null, "", false);
    }
  }

  private void members(Type type, java.util.function.Predicate<Symbol> wanted) {
    for (Type t : this.types.closure(type.hasTag(TypeTag.TYPEVAR) || type.hasTag(TypeTag.WILDCARD) ? type.getUpperBound() : type)) {
      if (!(t.tsym instanceof ClassSymbol c)) {
        continue;
      }
      var own = new ArrayList<Symbol>();
      c.members().getSymbols().forEach(own::add); // the last one first
      for (Symbol m : own.reversed()) {
        if ((m.flags() & Flags.SYNTHETIC) != 0 || m.isConstructor() || m.name.isEmpty() || m.name.toString().contains("$") || m.name.toString().startsWith("<") || !this.canUse(m, c) || !wanted.test(m)) {
          continue;
        }
        if (m instanceof MethodSymbol method) {
          Type seenFrom = this.types.memberType(type, method);
          if (this.seen.add(m.name + "(" + this.types.erasure(method.type).getParameterTypes() + ")")) {
            this.item(m.name.toString(), "method", seenFrom.getReturnType(), this.parameters(method, seenFrom), c.className(), m.isStatic());
          }
        } else if (m instanceof VarSymbol && this.seen.add(m.name.toString())) {
          this.item(m.name.toString(), (m.flags() & (Flags.STATIC | Flags.FINAL)) == (Flags.STATIC | Flags.FINAL) ? "constant" : "field", this.types.memberType(type, m), null, c.className(), m.isStatic());
        } else if (m instanceof ClassSymbol && this.seen.add("class " + m.name)) {
          this.item(m.name.toString(), "class", null, null, c.className(), true);
        }
      }
    }
  }

  private boolean canUse(Symbol m, ClassSymbol owner) {
    long access = m.flags() & Flags.AccessFlags;
    if (access == Flags.PUBLIC || this.inside == null) {
      return access == Flags.PUBLIC;
    }
    if (access == Flags.PRIVATE) {
      return this.inside.outermostClass() == owner.outermostClass();
    }
    return owner.packge() == this.inside.packge() || access == Flags.PROTECTED && this.inside.isSubClass(owner, this.types);
  }

  private List<String[]> parameters(MethodSymbol m, Type type) {
    var out = new ArrayList<String[]>();
    var given = type.getParameterTypes();
    var names = m.params == null && (m.flags() & Flags.VARARGS) == 0 && given.isEmpty() ? null : m.params();
    int i = 0;
    for (Type t : given) {
      String shown = name(t), name = names != null && i < names.size() ? names.get(i).name.toString() : "";
      if (m.isVarArgs() && i == given.size() - 1 && shown.endsWith("[]")) {
        shown = shown.substring(0, shown.length() - 2) + "...";
      }
      out.add(new String[] {name.matches("(arg|x|p)\\d+") ? "" : name, shown});
      i++;
    }
    return out;
  }

  private void item(String name, String kind, Type type, List<String[]> params, String owner, boolean isStatic) {
    if (this.out.charAt(this.out.length() - 1) != '[') {
      this.out.append(',');
    }
    this.describe(name, kind, type, params, owner, isStatic).append('}');
  }

  private StringBuilder describe(String name, String kind, Type type, List<String[]> params, String owner, boolean isStatic) {
    this.out.append("{\"name\":").append(text(name)).append(",\"kind\":\"").append(kind).append("\",\"type\":").append(type == null ? "null" : text(name(type)))
        .append(",\"owner\":").append(text(owner)).append(",\"static\":").append(isStatic).append(",\"params\":");
    if (params == null) {
      return this.out.append("null");
    }
    this.out.append('[');
    for (int i = 0; i < params.size(); i++) {
      this.out.append(i == 0 ? "" : ",").append("{\"name\":").append(text(params.get(i)[0])).append(",\"type\":").append(text(params.get(i)[1])).append('}');
    }
    return this.out.append(']');
  }

  /**
   * What the name at this position is, as JSON, or null, with the place where it is declared if that is in
   * one of the files.
   */
  static String describe(Types types, JCCompilationUnit unit, int position, Function<ClassSymbol, JCCompilationUnit> unitOf) {
    return new Look(types, unit).describe(position, unitOf);
  }

  /** Finds the name at a position. */
  private final class Finder extends TreeScanner {
      private final int position;
      Symbol found;
      Type type;
      int from;

      Finder(int position) {
        this.position = position;
      }

      private void check(int start, com.sun.tools.javac.util.Name name, Symbol symbol, Type type) {
        if (symbol != null && name != null && start >= 0 && this.position >= start && this.position <= start + name.length()) {
          this.found = symbol;
          this.type = type;
          this.from = start;
        }
      }

      @Override public void visitIdent(JCIdent t) {
        this.check(t.pos, t.name, t.sym, t.type);
      }

      @Override public void visitSelect(JCFieldAccess t) {
        super.visitSelect(t);
        int end = TreeInfo.getEndPos(t, Look.this.unit.endPositions);
        this.check(end - t.name.length(), t.name, t.sym, t.type);
      }

      @Override public void visitNewClass(JCNewClass t) {
        super.visitNewClass(t);
        if (this.found instanceof ClassSymbol && t.constructor instanceof MethodSymbol && TreeInfo.symbol(t.clazz) == this.found && !(t.constructor.owner.name.isEmpty())) {
          this.found = t.constructor;
          this.type = t.constructorType;
        }
      }

      @Override public void visitVarDef(JCVariableDecl t) {
        super.visitVarDef(t);
        this.check(t.pos, t.name, t.sym, t.type);
      }

      @Override public void visitMethodDef(JCMethodDecl t) {
        super.visitMethodDef(t);
        this.check(t.pos, t.sym != null && t.sym.isConstructor() ? t.sym.owner.name : t.name, t.sym, t.type);
      }

      @Override public void visitClassDef(JCClassDecl t) {
        super.visitClassDef(t);
        // javac's position is that of the word "class"
        this.check(Look.this.nameOf(t), t.name, t.sym, t.type);
      }
  }

  private String describe(int position, Function<ClassSymbol, JCCompilationUnit> unitOf) {
    var finder = new Finder(position);
    finder.scan(this.unit);
    Symbol s = finder.found;
    if (s == null || s.type == null || s.type.isErroneous() || s.kind == Kinds.Kind.PCK) {
      return null;
    }
    if (s instanceof MethodSymbol m) {
      Type type = finder.type != null && finder.type.hasTag(TypeTag.METHOD) ? finder.type : m.type;
      this.describe(m.isConstructor() ? m.owner.name.toString() : m.name.toString(), m.isConstructor() ? "constructor" : "method", m.isConstructor() ? null : type.getReturnType(), this.parameters(m, type), ((ClassSymbol) m.owner).className(), m.isStatic());
    } else if (s instanceof ClassSymbol c) {
      this.describe(c.name.toString(), "class", c.type.hasTag(TypeTag.CLASS) ? this.types.supertype(c.type) : null, null, c.className(), true);
    } else {
      boolean isLocal = s.owner.kind != Kinds.Kind.TYP;
      this.describe(s.name.toString(), isLocal ? "variable" : "field", s.type, null, isLocal ? "" : ((ClassSymbol) s.owner).className(), s.isStatic());
    }
    this.out.append(",\"from\":").append(finder.from);
    ClassSymbol outer = s instanceof ClassSymbol c ? c.outermostClass() : s.outermostClass();
    JCCompilationUnit home = outer == null ? null : unitOf.apply(outer);
    JCTree declared = home == null ? null : TreeInfo.declarationFor(s instanceof MethodSymbol m && m.isConstructor() && (m.flags() & Flags.GENERATEDCONSTR) != 0 ? m.owner : s, home);
    if (declared != null) {
      this.out.append(",\"file\":").append(text(home.sourcefile.getName())).append(",\"line\":").append(home.getLineMap().getLineNumber(declared.pos)).append(",\"column\":").append(home.getLineMap().getColumnNumber(declared.pos));
    }
    return this.out.append('}').toString();
  }

  private String source() {
    try {
      return this.unit.sourcefile.getCharContent(true).toString();
    } catch (java.io.IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
  }

  /** Where the name of a class stands in its declaration. */
  private int nameOf(JCClassDecl t) {
    if (t.name == null || t.name.isEmpty()) {
      return -1;
    }
    String source = this.source(), name = t.name.toString();
    int at = source.indexOf(name, t.pos);
    while (at >= 0 && (Character.isJavaIdentifierPart(source.charAt(at - 1)) || at + name.length() < source.length() && Character.isJavaIdentifierPart(source.charAt(at + name.length())))) {
      at = source.indexOf(name, at + 1);
    }
    return at;
  }

  /**
   * All places in the program where the thing at this position is named, as JSON:
   * {name, kind, places: {file: [positions]}}, or {problem: "library"} if it does not belong to the program. Null if there is no name.
   */
  static String usages(Types types, Iterable<JCCompilationUnit> units, String file, int position) {
    Symbol wanted = null;
    for (var unit : units) {
      if (unit.sourcefile.getName().equals(file)) {
        var look = new Look(types, unit);
        var finder = look.new Finder(position);
        finder.scan(unit);
        wanted = finder.found;
      }
    }
    if (wanted == null || wanted.kind == Kinds.Kind.PCK) {
      return null;
    }
    wanted = wanted.baseSymbol();
    if (wanted.isConstructor()) {
      wanted = wanted.owner;
    }
    var own = new java.util.HashSet<Symbol>();
    var methods = new ArrayList<MethodSymbol>();
    for (var unit : units) {
      new TreeScanner() {
        @Override public void visitClassDef(JCClassDecl t) {
          own.add(t.sym);
          super.visitClassDef(t);
        }

        @Override public void visitMethodDef(JCMethodDecl t) {
          if (t.sym != null) {
            methods.add(t.sym);
          }
          super.visitMethodDef(t);
        }
      }.scan(unit);
    }
    boolean isLocal = wanted.owner.kind != Kinds.Kind.TYP && !(wanted instanceof ClassSymbol);
    Symbol home = wanted instanceof ClassSymbol ? wanted : wanted.enclClass();
    // a component of a record is a field, a method and a parameter at once
    if (!isLocal && !own.contains(home) || home != null && (home.flags() & Flags.RECORD) != 0 && !(wanted instanceof ClassSymbol) || wanted.type != null && wanted.type.hasTag(TypeTag.ARRAY) && wanted.name.contentEquals("length") && home == null) {
      return "{\"problem\":\"library\"}";
    }
    // a method has one name with all those that replace it or that it replaces
    var same = new java.util.HashSet<Symbol>();
    same.add(wanted);
    if (wanted instanceof MethodSymbol) {
      for (boolean more = true; more;) {
        more = false;
        for (var m : methods) {
          if (!same.contains(m) && m.name == wanted.name && same.stream().anyMatch(s -> replaces(types, m, (MethodSymbol) s) || replaces(types, (MethodSymbol) s, m))) {
            more = same.add(m);
          }
        }
      }
      for (var s : same) {
        for (Type t : types.closure(s.enclClass().type)) {
          if (own.contains(t.tsym)) {
            continue;
          }
          for (Symbol other : t.tsym.members().getSymbolsByName(s.name)) {
            if (other instanceof MethodSymbol o && replaces(types, (MethodSymbol) s, o)) {
              return "{\"problem\":\"library\"}";
            }
          }
        }
      }
    }
    String name = wanted.name.toString();
    var out = new StringBuilder("{\"name\":").append(text(name)).append(",\"kind\":\"").append(wanted instanceof ClassSymbol ? "class" : wanted instanceof MethodSymbol ? "method" : isLocal ? "variable" : "field").append("\",\"places\":{");
    boolean isFirst = true;
    for (var unit : units) {
      var look = new Look(types, unit);
      String source = look.source();
      var places = new java.util.TreeSet<Integer>();
      new TreeScanner() {
        private void check(int at, Symbol symbol) {
          // javac also makes names that nobody has written
          if (symbol != null && at >= 0 && (same.contains(symbol.baseSymbol()) || symbol.isConstructor() && same.contains(symbol.owner)) && source.startsWith(name, at)) {
            places.add(at);
          }
        }

        @Override public void visitIdent(JCIdent t) {
          this.check(t.pos, t.sym);
        }

        @Override public void visitSelect(JCFieldAccess t) {
          super.visitSelect(t);
          this.check(TreeInfo.getEndPos(t, unit.endPositions) - t.name.length(), t.sym);
        }

        @Override public void visitReference(JCTree.JCMemberReference t) {
          super.visitReference(t);
          this.check(TreeInfo.getEndPos(t, unit.endPositions) - t.name.length(), t.sym);
        }

        @Override public void visitVarDef(JCVariableDecl t) {
          super.visitVarDef(t);
          this.check(t.pos, t.sym);
        }

        @Override public void visitMethodDef(JCMethodDecl t) {
          super.visitMethodDef(t);
          this.check(t.pos, t.sym);
        }

        @Override public void visitClassDef(JCClassDecl t) {
          super.visitClassDef(t);
          this.check(look.nameOf(t), t.sym);
        }
      }.scan(unit);
      if (!places.isEmpty()) {
        out.append(isFirst ? "" : ",").append(text(unit.sourcefile.getName())).append(':').append(places.toString().replace(" ", ""));
        isFirst = false;
      }
    }
    return out.append("}}").toString();
  }

  private static boolean replaces(Types types, MethodSymbol a, MethodSymbol b) {
    return !a.isStatic() && !b.isStatic() && !a.isConstructor() && !b.isConstructor() && a.owner != b.owner && a.enclClass().isSubClass(b.enclClass(), types) && a.overrides(b, a.enclClass(), types, false);
  }

  /** A type as learners write it. */
  private static String name(Type type) {
    return type.toString().replaceAll("@\\S+ ", "").replaceAll("\\b(?:[a-z_]\\w*\\.)+(?=[A-Z])", "").replace(",", ", ").replaceAll("capture#\\d+ of ", "").replaceAll(",\\s+", ", ");
  }

  private static String text(String s) {
    return ClassModel.text(s);
  }
}
