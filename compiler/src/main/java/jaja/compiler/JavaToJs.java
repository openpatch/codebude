package jaja.compiler;

import com.sun.tools.javac.code.Symtab;
import com.sun.tools.javac.code.Types;
import com.sun.tools.javac.comp.CompileStates.CompileState;
import com.sun.tools.javac.main.JavaCompiler;
import com.sun.tools.javac.tree.JCTree.JCCompilationUnit;
import com.sun.tools.javac.tree.TreeInfo;
import com.sun.tools.javac.util.Context;
import com.sun.tools.javac.util.Options;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.zip.ZipInputStream;
import javax.tools.Diagnostic;
import javax.tools.DiagnosticListener;
import javax.tools.JavaFileManager;
import javax.tools.JavaFileObject;

/** Compiles Java files in memory to JavaScript. The same on the JVM and in the browser. */
public final class JavaToJs {
  public record Message(boolean error, String code, String file, long line, long column, long start, long end, String text) {}

  private final Map<String, FileData> sources = new LinkedHashMap<>(), classes = new LinkedHashMap<>(), sdk = new LinkedHashMap<>();
  public final List<Message> messages = new ArrayList<>();
  /** The learner's classes, see {@link ClassModel}; null if the last run found syntax errors. */
  public String classModel;
  /** How long the parts of the last run took, in ms. */
  public final Map<String, Double> times = new LinkedHashMap<>();

  public void addSource(String name, String text) {
    put(this.sources, name, text.getBytes(StandardCharsets.UTF_8), false);
  }

  public void removeSource(String name) {
    this.sources.remove(name);
  }

  public void clearSources() {
    this.sources.clear();
  }

  /** @param sdkFiles true for java.base's signatures, false for a library's */
  public void addZip(byte[] zip, boolean sdkFiles) throws IOException {
    try (var in = new ZipInputStream(new ByteArrayInputStream(zip))) {
      for (var e = in.getNextEntry(); e != null; e = in.getNextEntry()) {
        if (!e.isDirectory()) {
          put(sdkFiles ? this.sdk : this.classes, e.getName(), in.readAllBytes(), sdkFiles);
        }
      }
    }
  }

  private static void put(Map<String, FileData> files, String name, byte[] data, boolean javaBase) {
    var f = new FileData(files);
    f.path = name;
    f.data = data;
    f.isJavaBase = javaBase;
    files.put(name, f);
  }

  /** @return null if the program has errors, see {@link #messages} */
  public ToJs.Result compile(String runtime, String learnerPrefix, boolean allPausable, String[] entries) {
    this.messages.clear();
    this.times.clear();
    this.classModel = null;
    var context = new Context();
    context.put(DiagnosticListener.class, (DiagnosticListener<JavaFileObject>) this::report);
    context.put(JavaFileManager.class, new FileManagerImpl(this.sources, this.classes, this.sdk, new LinkedHashMap<>()));
    Options.instance(context).put("should-stop.ifError", "FLOW");
    long t = System.nanoTime();
    var javac = new Javac(context);
    javac.prepare();
    t = this.lap("prepare", t);
    var desugared = javac.run(this.sources.values(), units -> this.classModel = ClassModel.of(units, name -> ToJs.isLearner(name, learnerPrefix)));
    t = this.lap("javac", t);
    if (javac.errorCount() > 0) {
      return null;
    }
    var result = ToJs.convert(Symtab.instance(context), Types.instance(context), desugared, runtime, learnerPrefix, allPausable, entries);
    this.lap("js", t);
    return result;
  }

  /** Answers a question about one file. Only this file's methods are looked into, so a large library costs little. */
  String look(String name, int position, boolean complete) {
    var original = this.sources.get(name);
    if (original == null) {
      return null;
    }
    if (!complete) {
      return this.look(name, position, null);
    }
    String text = new String(original.data, StandardCharsets.UTF_8), found = this.look(name, position, withMark(text, position));
    // no statement is possible here: between the methods of a class
    String method = found == null ? withMethod(text, position) : null;
    return method == null ? found : this.look(name, position, method);
  }

  /** All places where the thing at this position is named, see {@link Look#usages}. */
  String usages(String name, int position) {
    var context = new Context();
    boolean[] failed = {false};
    context.put(DiagnosticListener.class, (DiagnosticListener<JavaFileObject>) d -> failed[0] |= d.getKind() == javax.tools.Diagnostic.Kind.ERROR);
    context.put(JavaFileManager.class, new FileManagerImpl(this.sources, this.classes, this.sdk, new LinkedHashMap<>()));
    Options.instance(context).put("should-stop.ifError", "FLOW");
    var javac = new Javac(context);
    javac.prepare();
    var units = javac.look(this.sources.values(), null);
    // names that javac does not understand would be missed
    return failed[0] ? "{\"problem\":\"errors\"}" : Look.usages(Types.instance(context), units, name, position);
  }

  /** @param marked the text with {@link Look#HERE}, or null for a question about the text as it is */
  private String look(String name, int position, String marked) {
    boolean complete = marked != null;
    var original = this.sources.get(name);
    try {
      if (complete) {
        put(this.sources, name, marked.getBytes(StandardCharsets.UTF_8), false);
      }
      var context = new Context();
      context.put(DiagnosticListener.class, (DiagnosticListener<JavaFileObject>) d -> { });
      context.put(JavaFileManager.class, new FileManagerImpl(this.sources, this.classes, this.sdk, new LinkedHashMap<>()));
      Options.instance(context).put("should-stop.ifError", "FLOW");
      var javac = new Javac(context);
      javac.prepare();
      var units = javac.look(this.sources.values(), name);
      var types = Types.instance(context);
      for (var unit : units) {
        if (unit.sourcefile.getName().equals(name)) {
          return complete ? Look.complete(types, unit) : Look.describe(types, unit, position, c -> {
            for (var u : units) {
              if (c.sourcefile != null && u.sourcefile.getName().equals(c.sourcefile.getName())) {
                return u;
              }
            }
            return null;
          });
        }
      }
      return null;
    } finally {
      this.sources.put(name, original);
    }
  }

  /** Puts a name where the learner is typing, and closes what the rest of the line leaves open, so that javac sees a statement. */
  private static String withMark(String text, int position) {
    int from = position, to = position;
    while (from > 0 && Character.isJavaIdentifierPart(text.charAt(from - 1))) {
      from--;
    }
    while (to < text.length() && Character.isJavaIdentifierPart(text.charAt(to))) {
      to++;
    }
    int end = text.indexOf('\n', to);
    String rest = end < 0 ? text.substring(to) : text.substring(to, end);
    String mark = Look.HERE;
    if (rest.isBlank()) {
      int start = Math.max(Math.max(text.lastIndexOf(';', from - 1), text.lastIndexOf('{', from - 1)), text.lastIndexOf('}', from - 1)) + 1, open = 0;
      for (int i = start; i < from; i++) {
        open += text.charAt(i) == '(' ? 1 : text.charAt(i) == ')' ? -1 : 0;
      }
      mark += open > 0 ? ")".repeat(open) + ";" : "();";
    }
    return text.substring(0, from) + mark + text.substring(to);
  }

  /** Puts a method where the learner has begun one: "whenCl" or "public void whenCl". Null if the line holds something else. */
  private static String withMethod(String text, int position) {
    int from = text.lastIndexOf('\n', position - 1) + 1;
    return !text.substring(from, position).matches("\\s*([\\w<>\\[\\]]+\\s+)*\\w*") ? null : text.substring(0, from) + "void " + Look.HERE + "() {}" + text.substring(position);
  }

  private long lap(String name, long since) {
    long now = System.nanoTime();
    this.times.put(name, (now - since) / 1e6);
    return now;
  }

  private void report(Diagnostic<? extends JavaFileObject> d) {
    this.messages.add(new Message(d.getKind() == Diagnostic.Kind.ERROR, d.getCode(), d.getSource() == null ? null : d.getSource().getName(),
        d.getLineNumber(), d.getColumnNumber(), d.getStartPosition(), d.getEndPosition(), d.getMessage(null)));
  }

  private static final class Javac extends JavaCompiler {
    Javac(Context context) {
      super(context);
    }

    /** One unnamed module on top of java.base; javac would otherwise look for all modules. */
    void prepare() {
      this.syms.unnamedModule.visiblePackages = new LinkedHashMap<>();
      this.syms.unnamedModule.readModules = Set.of(this.syms.unnamedModule, this.syms.java_base);
      this.syms.java_base.complete();
      for (var export : this.syms.java_base.exports) {
        this.syms.unnamedModule.visiblePackages.put(export.packge.fullname, export.packge);
      }
    }

    /** Source libraries may provide a small shim for a package also present in the SDK. */
    com.sun.tools.javac.util.List<JCCompilationUnit> enterSources(com.sun.tools.javac.util.List<JCCompilationUnit> units) {
      for (var unit : units) {
        var declaration = unit.getPackage();
        if (declaration != null) {
          this.syms.unnamedModule.visiblePackages.remove(TreeInfo.fullName(declaration.pid));
        }
      }
      return this.enterTrees(units);
    }

    /** Reads all files, and finds the types in the one with this name. */
    /** @param name the file whose types are needed, or null for all */
    Iterable<JCCompilationUnit> look(Iterable<FileData> sources, String name) {
      var files = com.sun.tools.javac.util.List.<JavaFileObject>nil();
      for (var f : sources) {
        files = files.append(f);
      }
      var units = this.parseFiles(files);
      this.enterSources(this.initModules(units));
      for (var env : new ArrayList<>(this.todo)) {
        if (name == null || env.toplevel.sourcefile.getName().equals(name)) {
          this.attribute(env);
        }
      }
      return units;
    }

    java.util.Queue<com.sun.tools.javac.util.Pair<com.sun.tools.javac.comp.Env<com.sun.tools.javac.comp.AttrContext>, com.sun.tools.javac.tree.JCTree.JCClassDecl>>
        run(Iterable<FileData> sources, Consumer<Iterable<JCCompilationUnit>> parsed) {
      var files = com.sun.tools.javac.util.List.<JavaFileObject>nil();
      for (var f : sources) {
        files = files.append(f);
      }
      ToJs.trace.accept("parse");
      var trees = this.parseFiles(files);
      if (this.errorCount() == 0) {
        parsed.accept(trees);
      }
      var units = this.stopIfError(CompileState.ENTER, trees);
      ToJs.trace.accept("enter");
      this.enterSources(this.stopIfError(CompileState.ENTER, this.initModules(units)));
      ToJs.trace.accept("attribute");
      var attributed = this.attribute(this.todo);
      ToJs.trace.accept("flow");
      var flowed = this.flow(attributed);
      ToJs.trace.accept("desugar");
      return this.desugar(flowed);
    }
  }
}
