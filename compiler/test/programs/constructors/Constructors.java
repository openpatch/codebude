import java.math.BigDecimal;
import java.math.RoundingMode;

/** Ground truth for the BigDecimal(double) constructor and Class.forName(String), compared
 *  against the Jaja runtime by ../constructors.sh. */
public class Constructors {
  public static void main(String[] args) {
    double[] values = { 0.0, -0.0, 1.0, 2.0, 10.0, 0.5, 0.75, 0.1, 0.3, 2.675, 1.005, -2.675, -0.001,
        1e18, 1e22, 1e-8, 1e-7, 320.50, 123456.789, 4.35, 2.5, 0.3333333333333333,
        Double.MIN_VALUE, Double.MAX_VALUE, 1e-310, 9.223372036854776E18, 1.2345e-10, 5e-324 };
    for (double v : values) {
      BigDecimal b = new BigDecimal(v);
      System.out.println(v + " | " + b + " | scale=" + b.scale() + " | plain=" + b.toPlainString());
    }
    // The Names.fine pipeline the game reverts to.
    for (double v : new double[] { 1.005, -2.675, 9.999, -0.001, 1.0e18, 1.0e-8, 320.50, 2.675, 0.0005, 1.2345, 0.0004, 100.0 }) {
      String text = new BigDecimal(v).setScale(3, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
      System.out.println("fine(" + v + ") = " + text);
    }
    try { new BigDecimal(Double.NaN); System.out.println("NaN: no throw"); }
    catch (NumberFormatException e) { System.out.println("NaN: NumberFormatException"); }
    try { new BigDecimal(Double.POSITIVE_INFINITY); System.out.println("Inf: no throw"); }
    catch (NumberFormatException e) { System.out.println("Inf: NumberFormatException"); }
    try { Class.forName("no.such.Class"); System.out.println("forName missing: no throw"); }
    catch (ClassNotFoundException e) { System.out.println("forName missing: ClassNotFoundException"); }
    try { System.out.println("forName String: " + Class.forName("java.lang.String").getName()); }
    catch (ClassNotFoundException e) { System.out.println("forName String: threw"); }
    // The SteamService.load pattern.
    try {
      Class<?> type = Class.forName("boneyard.steam.Steamworks");
      System.out.println("steam: loaded " + type.getName());
    } catch (ReflectiveOperationException | LinkageError | RuntimeException e) {
      System.out.println("steam: none");
    }
  }
}
