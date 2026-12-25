package jaja.compiler;

import com.sun.tools.javac.code.Symtab;
import com.sun.tools.javac.code.Types;
import com.sun.tools.javac.comp.CompileStates.CompileState;
import com.sun.tools.javac.main.JavaCompiler;
import com.sun.tools.javac.tree.JCTree.JCCompilationUnit;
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
      this.enterTrees(this.stopIfError(CompileState.ENTER, this.initModules(units)));
      ToJs.trace.accept("attribute");
      var attributed = this.attribute(this.todo);
      ToJs.trace.accept("flow");
      var flowed = this.flow(attributed);
      ToJs.trace.accept("desugar");
      return this.desugar(flowed);
    }
  }
}
