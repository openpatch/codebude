package jaja.compiler;

import java.nio.file.Files;
import java.nio.file.Path;

/** On the JVM: Main sdk.zip runtime.js out.js prefix mixed|all entry,entry source directories... */
public final class Main {
  public static void main(String[] a) throws Exception {
    var c = new JavaToJs();
    c.addZip(Files.readAllBytes(Path.of(a[0])), true);
    for (int i = 6; i < a.length; i++) {
      Path root = Path.of(a[i]);
      try (var s = Files.walk(root)) {
        for (Path f : s.filter(f -> f.toString().endsWith(".java") && !f.endsWith("module-info.java") && !f.endsWith("package-info.java")).sorted().toList()) {
          c.addSource((Files.isDirectory(root) ? root.relativize(f) : f.getFileName()).toString(), Files.readString(f));
        }
      }
    }
    var r = c.compile(Files.readString(Path.of(a[1])), a[3], a[4].equals("all"), a[5].split(","));
    for (var m : c.messages) System.err.println(m.file() + ":" + m.line() + " " + m.text());
    if (r == null) System.exit(1);
    Files.writeString(Path.of(a[2]), r.js());
    Files.write(Path.of(a[2] + ".jdk.txt"), r.learnerJdkMembers());
    System.err.println(r.summary() + " " + c.times);
  }
}
