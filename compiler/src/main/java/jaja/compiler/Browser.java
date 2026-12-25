package jaja.compiler;

import java.io.IOException;
import org.teavm.jso.JSExport;
import org.teavm.jso.JSProperty;
import org.teavm.jso.typedarrays.Int8Array;

/** What the WebAssembly module offers to JavaScript. */
public final class Browser {
  private final JavaToJs compiler = new JavaToJs();
  private ToJs.Result result;

  private Browser() {
    ToJs.print = Numbers::toString;
  }

  @JSExport
  public static Browser create() {
    return new Browser();
  }

  @JSExport
  public void addSource(String name, String text) {
    this.compiler.addSource(name, text);
  }

  @JSExport
  public void removeSource(String name) {
    this.compiler.removeSource(name);
  }

  /** The JDK members which the learner's code uses: class.staticMember or class#member. */
  @JSExport
  public String[] jdkMembers() {
    return this.result == null ? new String[0] : this.result.learnerJdkMembers().toArray(new String[0]);
  }

  /** The learner's classes as JSON, or null if there are syntax errors. */
  @JSExport
  public String classModel() {
    return this.compiler.classModel;
  }

  /** Prints when each phase starts. */
  @JSExport
  public void trace() {
    long start = System.currentTimeMillis();
    ToJs.trace = p -> System.out.println(System.currentTimeMillis() - start + " ms " + p);
  }

  @JSExport
  public void clearSources() {
    this.compiler.clearSources();
  }

  @JSExport
  public void addZip(Int8Array zip, boolean sdk) throws IOException {
    this.compiler.addZip(zip.copyToJavaArray(), sdk);
  }

  /** @return the JavaScript, or null if there are errors */
  @JSExport
  public String compile(String runtime, String learnerPrefix, boolean allPausable, String[] entries) {
    this.result = this.compiler.compile(runtime, learnerPrefix, allPausable, entries);
    return this.result == null ? null : this.result.js();
  }

  /** What can stand at this position of a file, see {@link Look}; JSON or null. The compiler's result stays as it is. */
  @JSExport
  public String complete(String file, int position) {
    return this.compiler.look(file, position, true);
  }

  /** What the name at this position is; JSON or null. */
  @JSExport
  public String describe(String file, int position) {
    return this.compiler.look(file, position, false);
  }

  /** All places of the name at this position; JSON or null. */
  @JSExport
  public String usages(String file, int position) {
    return this.compiler.usages(file, position);
  }

  @JSExport
  @JSProperty
  public String getSummary() {
    return this.result == null ? "" : this.result.summary() + " " + this.compiler.times;
  }

  @JSExport
  public Message[] messages() {
    return this.compiler.messages.stream().map(Message::new).toArray(Message[]::new);
  }

  public static final class Message {
    private final JavaToJs.Message m;

    Message(JavaToJs.Message m) {
      this.m = m;
    }

    @JSExport @JSProperty public boolean isError() { return this.m.error(); }
    @JSExport @JSProperty public String getCode() { return this.m.code(); }
    @JSExport @JSProperty public String getFile() { return this.m.file(); }
    @JSExport @JSProperty public int getLine() { return (int) this.m.line(); }
    @JSExport @JSProperty public int getColumn() { return (int) this.m.column(); }
    @JSExport @JSProperty public int getStart() { return (int) this.m.start(); }
    @JSExport @JSProperty public int getEnd() { return (int) this.m.end(); }
    @JSExport @JSProperty public String getText() { return this.m.text(); }
  }

  public static void main(String[] args) {}
}
