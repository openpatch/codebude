package jaja.compiler;

import com.sun.tools.javac.code.Flags;
import com.sun.tools.javac.tree.JCTree;
import com.sun.tools.javac.tree.JCTree.JCClassDecl;
import com.sun.tools.javac.tree.JCTree.JCCompilationUnit;
import com.sun.tools.javac.tree.JCTree.JCExpression;
import com.sun.tools.javac.tree.JCTree.JCMethodDecl;
import com.sun.tools.javac.tree.JCTree.JCVariableDecl;
import com.sun.tools.javac.tree.TreeInfo;
import java.util.function.Predicate;

/**
 * The learner's classes as a class diagram shows them, as JSON. It needs only the parsed files, so the
 * program may still have errors. Types are written as in the source, without the names of packages.
 */
final class ClassModel {
  private final StringBuilder out = new StringBuilder("[");
  private final Predicate<String> isLearner;
  private JCCompilationUnit unit;

  private ClassModel(Predicate<String> isLearner) {
    this.isLearner = isLearner;
  }

  /** @param isLearner whether a class with this full name is shown */
  static String of(Iterable<JCCompilationUnit> units, Predicate<String> isLearner) {
    var model = new ClassModel(isLearner);
    for (var unit : units) {
      model.unit = unit;
      String prefix = unit.getPackageName() == null ? "" : unit.getPackageName() + ".";
      if (isLearner.test(prefix)) {
        for (JCTree tree : unit.defs) {
          if (tree instanceof JCClassDecl c) {
            model.type(c, prefix);
          }
        }
      }
    }
    return model.out.append("]").toString();
  }

  private void type(JCClassDecl c, String prefix) {
    String name = prefix + c.name;
    long flags = c.mods.flags;
    String kind = (flags & Flags.ANNOTATION) != 0 ? "annotation" : (flags & Flags.INTERFACE) != 0 ? "interface"
        : (flags & Flags.ENUM) != 0 ? "enum" : (flags & Flags.RECORD) != 0 ? "record" : "class";
    this.next().append("{\"name\":").append(text(name)).append(",\"simpleName\":").append(text(c.name.toString()))
        .append(",\"kind\":").append(text(kind)).append(",\"abstract\":").append((flags & Flags.ABSTRACT) != 0)
        .append(",\"file\":").append(text(this.unit.sourcefile.getName())).append(",\"line\":").append(this.line(c))
        .append(",\"superclass\":").append(c.extending == null ? "null" : text(type(c.extending)))
        .append(",\"interfaces\":[");
    for (JCExpression i : c.implementing) {
      this.next().append(text(type(i)));
    }
    boolean inInterface = kind.equals("interface") || kind.equals("annotation");
    this.out.append("],\"constants\":[");
    for (JCTree d : c.defs) {
      if (d instanceof JCVariableDecl v && (v.mods.flags & Flags.ENUM) != 0) {
        this.next().append(text(v.name.toString()));
      }
    }
    this.out.append("],\"attributes\":[");
    for (JCTree d : c.defs) {
      if (d instanceof JCVariableDecl v && (v.mods.flags & Flags.ENUM) == 0) {
        this.member(v.name.toString(), v.mods.flags, inInterface, v).append(",\"type\":").append(text(type(v.vartype)))
            .append(",\"static\":").append(inInterface || (v.mods.flags & Flags.STATIC) != 0).append("}");
      }
    }
    this.out.append("],\"methods\":[");
    for (JCTree d : c.defs) {
      if (d instanceof JCMethodDecl m && (m.mods.flags & Flags.GENERATEDCONSTR) == 0) {
        boolean constructor = TreeInfo.isConstructor(m);
        this.member(constructor ? c.name.toString() : m.name.toString(), m.mods.flags, inInterface, m)
            .append(",\"type\":").append(constructor ? "null" : text(type(m.restype)))
            .append(",\"static\":").append((m.mods.flags & Flags.STATIC) != 0)
            .append(",\"abstract\":").append((m.mods.flags & Flags.ABSTRACT) != 0 || inInterface && m.body == null)
            .append(",\"parameters\":[");
        for (JCVariableDecl p : m.params) {
          this.next().append("{\"name\":").append(text(p.name.toString())).append(",\"type\":")
              .append(text((p.mods.flags & Flags.VARARGS) != 0 && type(p.vartype).endsWith("[]") ? type(p.vartype).replaceFirst("\\[\\]$", "...") : type(p.vartype))).append("}");
        }
        this.out.append("]}");
      }
    }
    this.out.append("]}");
    for (JCTree d : c.defs) {
      if (d instanceof JCClassDecl inner) {
        this.type(inner, name + "$");
      }
    }
  }

  private StringBuilder member(String name, long flags, boolean inInterface, JCTree tree) {
    String visibility = (flags & Flags.PRIVATE) != 0 ? "-" : (flags & Flags.PUBLIC) != 0 || inInterface ? "+" : (flags & Flags.PROTECTED) != 0 ? "#" : "~";
    return this.next().append("{\"name\":").append(text(name)).append(",\"visibility\":\"").append(visibility).append("\",\"line\":").append(this.line(tree));
  }

  private int line(JCTree tree) {
    return this.unit.getLineMap() == null ? 0 : (int) this.unit.getLineMap().getLineNumber(tree.pos);
  }

  /** A comma, unless this is the first element of a list. */
  private StringBuilder next() {
    return this.out.charAt(this.out.length() - 1) == '[' ? this.out : this.out.append(',');
  }

  private static String type(JCTree tree) {
    return tree == null ? "var" : tree.toString().replaceAll("\\b(?:[a-z_]\\w*\\.)+(?=[A-Z])", "").replaceAll("@\\w+(?:\\([^)]*\\))? ?", "");
  }

  private static String text(String s) {
    var r = new StringBuilder("\"");
    for (int i = 0; i < s.length(); i++) {
      char c = s.charAt(i);
      if (c == '"' || c == '\\') {
        r.append('\\').append(c);
      } else if (c < ' ') {
        r.append(' ');
      } else {
        r.append(c);
      }
    }
    return r.append('"').toString();
  }
}
