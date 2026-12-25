import java.io.*; import java.lang.classfile.*; import java.net.URI; import java.nio.file.*; import java.util.zip.*;
import static java.lang.classfile.ClassFile.*;

/** java Sdk.java out.zip: signatures of java.base's java.* packages, for javac. No code, nothing private. */
public class Sdk {
  static boolean hidden(int f) { return (f & (ACC_PUBLIC | ACC_PROTECTED)) == 0; }
  public static void main(String[] a) throws Exception {
    Path base = FileSystems.getFileSystem(URI.create("jrt:/")).getPath("modules", "java.base"); var cf = ClassFile.of(ClassFile.DebugElementsOption.DROP_DEBUG); int[] n = {0};
    try (var zip = new ZipOutputStream(new FileOutputStream(a[0])); var files = Files.walk(base)) {
      for (Path p : files.filter(f -> f.toString().endsWith(".class")).sorted().toList()) {
        String name = base.relativize(p).toString(); byte[] b = Files.readAllBytes(p);
        if (!name.equals("module-info.class")) {
          if (!name.startsWith("java/")) continue;
          var m = cf.parse(b); String s = name.substring(name.lastIndexOf('/') + 1); if (s.matches(".*\\$\\d.*")) continue;
          b = cf.transformClass(m, (cb, e) -> {
            if (e instanceof MethodModel x) { if (!hidden(x.flags().flagsMask())) cb.transformMethod(x, (mb, y) -> { if (!(y instanceof CodeModel)) mb.with(y); }); }
            else if (e instanceof FieldModel x) { if (!hidden(x.flags().flagsMask())) cb.with(x); }
            else cb.with(e);
          });
        }
        zip.putNextEntry(new ZipEntry(name)); zip.write(b); zip.closeEntry(); n[0]++;
      }
    }
    System.out.println(n[0] + " classes, " + new File(a[0]).length() / 1024 + " kB");
  }
}
