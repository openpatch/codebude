package probe;

import java.awt.Toolkit;
import java.awt.datatransfer.*;
import java.io.*;
import java.lang.reflect.Field;
import java.math.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.SecureRandom;
import java.util.*;

public class Library {
  enum Flag { RED, BLUE }
  static class Parent { public int value = 7; }
  static class Child extends Parent {
    private double value;
    private String label;
    public static long count = 42;
  }

  public static void main(String[] args) throws Exception {
    Collection<Flag> all = List.of(Flag.BLUE, Flag.RED, Flag.BLUE);
    EnumSet<Flag> copy = EnumSet.copyOf(all);
    System.out.println(copy);
    copy.clear();
    System.out.println(EnumSet.copyOf(copy).size());
    try { EnumSet.copyOf(List.<Flag>of()); }
    catch (IllegalArgumentException expected) { System.out.println("empty"); }

    for (char c : "09afAFzZg \u0665\uff11\uff21\uff5a\u00e4".toCharArray())
      System.out.println(Character.digit(c, 16) + " " + Character.digit(c, 36) + " " + Character.digit((int) c, 8) + " " + Character.digit(c, 1) + " " + Character.digit(c, 37));
    System.out.println(Character.digit(0x1D7D9, 10) + " " + Character.digit(0, 10));

    SecureRandom random = new SecureRandom();
    random.nextBytes(new byte[70000]);
    random.nextLong();
    System.out.println(random.nextInt(1));

    for (String v : List.of("0x10", "-#80000000", "017", "09", "2147483648", "17x")) {
      System.setProperty("tour.step", v);
      System.out.println(Integer.getInteger("tour.step", -1));
    }
    System.getProperties().setProperty("tour.step", "15");
    System.out.println(Integer.getInteger("tour.step"));
    System.clearProperty("tour.step");
    System.out.println(Integer.getInteger("tour.step"));

    for (double d : new double[]{1.005, -2.675, 9.999, -0.001, 1.0e18, 1.0e-8, 320.50}) {
      BigDecimal x = BigDecimal.valueOf(d).setScale(2, RoundingMode.HALF_UP);
      System.out.println(x.toPlainString() + " " + x.stripTrailingZeros().toPlainString());
    }
    System.out.println(BigDecimal.valueOf(Double.MIN_VALUE).toPlainString());
    System.out.println(BigDecimal.valueOf(Long.MAX_VALUE).setScale(-2, RoundingMode.HALF_UP).toPlainString());

    Properties props = new Properties();
    props.load(new StringReader(" # skip\n a\\ b\\:c :   Grüße\\\r\n   Welt\\u0021\nx\\=y = \\ leading\\t#!\n"));
    var bytes = new ByteArrayOutputStream();
    props.store(bytes, null);
    var again = new Properties();
    again.load(new ByteArrayInputStream(bytes.toByteArray()));
    System.out.println(again.getProperty("a b:c"));
    Path path = Path.of("settings.properties");
    try (var w = Files.newBufferedWriter(path, StandardCharsets.UTF_8)) { props.store(w, "settings"); }
    Properties restored = new Properties();
    try (var r = Files.newBufferedReader(path)) { restored.load(r); }
    System.out.println(restored.getProperty("a b:c"));
    System.out.println(restored.getProperty("x=y"));
    try (var out = Files.newOutputStream(path)) { props.store(out, null); }
    try (var in = Files.newInputStream(path)) { restored.clear(); restored.load(in); }
    System.out.println(restored.getProperty("a b:c"));
    try (var w = Files.newBufferedWriter(path)) { w.write("one"); w.newLine(); }
    try (var w = Files.newBufferedWriter(path, StandardOpenOption.APPEND)) { w.write("two"); }
    try (var r = Files.newBufferedReader(path)) { System.out.println(r.readLine() + r.readLine() + r.readLine()); }

    Class<?> c = Library.class;
    System.out.println(c.getResource("messages.properties").openStream().read());
    System.out.println(c.getResourceAsStream("/probe/messages.properties").read());
    System.out.println(c.getClassLoader().getResource("missing") == null);
    ResourceBundle b = ResourceBundle.getBundle("probe.messages", Locale.GERMANY);
    System.out.println(b.getString("hello") + b.getString("end") + b.getLocale().getLanguage());
    try { b.getString("unknown"); }
    catch (MissingResourceException expected) { System.out.println("missing"); }
    var direct = new PropertyResourceBundle(c.getClassLoader().getResourceAsStream("probe/messages_de.properties"));
    System.out.println(direct.getString("hello"));

    Child child = new Child();
    Field inherited = child.getClass().getField("value");
    System.out.println(inherited.getDouble(child));
    Field field = child.getClass().getDeclaredField("value");
    field.setAccessible(true);
    field.setDouble(child, 2.5);
    System.out.println(field.get(child));
    field.set(child, 11);
    System.out.println(child.value);
    Field label = Child.class.getDeclaredField("label");
    label.setAccessible(true);
    label.set(child, "saved");
    System.out.println(child.label);
    System.out.println(Child.class.getField("count").getLong(null));
    try { field.set(child, "bad"); }
    catch (IllegalArgumentException expected) { System.out.println("type"); }
    try { Child.class.getField("label"); }
    catch (NoSuchFieldException expected) { System.out.println("private"); }

    Clipboard clipboard = args.length == 0 ? new Clipboard("test") : Toolkit.getDefaultToolkit().getSystemClipboard();
    var selection = new StringSelection("seed");
    clipboard.setContents(selection, selection);
    System.out.println(clipboard.getData(DataFlavor.stringFlavor));
    System.out.println(clipboard.getContents(null).getTransferData(DataFlavor.stringFlavor));
  }
}
