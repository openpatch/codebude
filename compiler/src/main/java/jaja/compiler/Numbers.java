package jaja.compiler;

import java.math.BigDecimal;
import java.math.BigInteger;
import org.teavm.jso.JSBody;

/** Number literals, exactly rounded. TeaVM 0.17's own parsers are sometimes off by one step. Browser only. */
public final class Numbers {
  private Numbers() {}

  @JSBody(params = "s", script = "return Number(s);")
  private static native double number(String s);

  @JSBody(params = "d", script = "return d.toExponential();")
  private static native String digits(double d);

  /** Like Double.toString on the JVM: the shortest digits that give d. */
  public static String toString(double d) {
    if (Double.isNaN(d) || Double.isInfinite(d) || d == 0) {
      return Double.toString(d);
    }
    if (d / 2 == 0) {
      return d < 0 ? "-4.9E-324" : "4.9E-324"; // Java writes two digits, JavaScript 5e-324
    }
    String e = digits(Math.abs(d));
    int at = e.indexOf('e');
    int exp = Integer.parseInt(e.charAt(at + 1) == '+' ? e.substring(at + 2) : e.substring(at + 1));
    String all = e.substring(0, at).replace(".", "");
    String sign = d < 0 ? "-" : "";
    if (exp >= 7 || exp < -3) {
      return sign + all.charAt(0) + "." + (all.length() > 1 ? all.substring(1) : "0") + "E" + exp;
    }
    if (exp < 0) {
      return sign + "0." + "0".repeat(-exp - 1) + all;
    }
    all += "0".repeat(Math.max(0, exp + 2 - all.length()));
    return sign + all.substring(0, exp + 1) + "." + all.substring(exp + 1);
  }

  public static Double parseDouble(String s) {
    return hex(s) ? Double.valueOf(hexValue(s, 53, -1074)) : Double.valueOf(number(plain(s)));
  }

  public static Float parseFloat(String s) {
    if (hex(s)) {
      return (float) hexValue(s, 24, -149);
    }
    String p = plain(s);
    double d = number(p);
    return exact(p, d, (float) d);
  }

  /** Rounding to double first goes wrong only if d lies exactly between two floats. */
  private static Float exact(String s, double d, float f) {
    if (Double.isInfinite(d) || d == f) {
      return f;
    }
    float other = d > f ? Math.nextUp(f) : Math.nextDown(f);
    if (Float.isInfinite(f) || Float.isInfinite(other) || d != ((double) f + (double) other) / 2) {
      return f;
    }
    int c = new BigDecimal(s).compareTo(new BigDecimal(d));
    return c == 0 ? f : (c > 0) == (other > f) ? other : f;
  }

  private static boolean hex(String s) {
    return s.startsWith("0x") || s.startsWith("0X");
  }

  /** 0x1.8p1, rounded half to even to so many bits; the last bit is worth at least 2^min. */
  private static double hexValue(String s, int bits, int min) {
    int p = Math.max(s.indexOf('p'), s.indexOf('P'));
    char last = s.charAt(s.length() - 1);
    int end = Character.isDigit(last) ? s.length() : s.length() - 1;
    int exp = Integer.parseInt(s.charAt(p + 1) == '+' ? s.substring(p + 2, end) : s.substring(p + 1, end));
    String m = s.substring(2, p);
    int dot = m.indexOf('.');
    if (dot >= 0) {
      exp -= 4 * (m.length() - dot - 1);
      m = m.substring(0, dot) + m.substring(dot + 1);
    }
    var v = new BigInteger(m, 16);
    int drop = Math.max(v.bitLength() - bits, min - exp);
    if (drop > 0) {
      var rest = v.and(BigInteger.ONE.shiftLeft(drop).subtract(BigInteger.ONE));
      int half = rest.compareTo(BigInteger.ONE.shiftLeft(drop - 1));
      v = v.shiftRight(drop);
      exp += drop;
      if (half > 0 || half == 0 && v.testBit(0)) {
        v = v.add(BigInteger.ONE);
      }
    }
    double d = v.longValue();
    for (; exp > 0 && d != 0 && !Double.isInfinite(d); exp--) {
      d *= 2;
    }
    for (; exp < 0 && d != 0; exp++) {
      d /= 2;
    }
    return d;
  }

  private static String plain(String s) {
    char c = s.charAt(s.length() - 1);
    return c == 'f' || c == 'F' || c == 'd' || c == 'D' ? s.substring(0, s.length() - 1) : s;
  }
}
