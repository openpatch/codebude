package java.awt;

/** The small part of java.awt.Color used by Zeichnen mit Java. */
public class Color {
  public int red;
  public int green;
  public int blue;
  /** Alpha as a fraction, as in the online-ide version of the library. */
  public double alpha;

  public static final Color BLACK = new Color(0, 0, 0);
  public static final Color WHITE = new Color(255, 255, 255);
  public static final Color RED = new Color(255, 0, 0);
  public static final Color GREEN = new Color(0, 255, 0);
  public static final Color BLUE = new Color(0, 0, 255);
  public static final Color YELLOW = new Color(255, 255, 0);
  public static final Color ORANGE = new Color(255, 200, 0);
  public static final Color PINK = new Color(255, 175, 175);
  public static final Color MAGENTA = new Color(255, 0, 255);
  public static final Color CYAN = new Color(0, 255, 255);
  public static final Color GRAY = new Color(128, 128, 128);
  public static final Color DARK_GRAY = new Color(64, 64, 64);
  public static final Color LIGHT_GRAY = new Color(192, 192, 192);

  public Color(int red, int green, int blue) {
    this(red, green, blue, 1.0);
  }

  public Color(int red, int green, int blue, double alpha) {
    if (red < 0 || red > 255) throw new IllegalArgumentException("Red value out of range: " + red);
    if (green < 0 || green > 255) throw new IllegalArgumentException("Green value out of range: " + green);
    if (blue < 0 || blue > 255) throw new IllegalArgumentException("Blue value out of range: " + blue);
    if (alpha < 0 || alpha > 1) throw new IllegalArgumentException("Alpha value out of range: " + alpha);
    this.red = red;
    this.green = green;
    this.blue = blue;
    this.alpha = alpha;
  }

  public Color(int red, int green, int blue, int alpha) {
    this(red, green, blue, alpha / 255.0);
  }

  public int getRed() { return red; }
  public int getGreen() { return green; }
  public int getBlue() { return blue; }
  public int getAlpha() { return (int) Math.round(alpha * 255); }

  @Override
  public boolean equals(Object other) {
    if (!(other instanceof Color c)) return false;
    return red == c.red && green == c.green && blue == c.blue && alpha == c.alpha;
  }

  @Override
  public int hashCode() {
    int result = red;
    result = 31 * result + green;
    result = 31 * result + blue;
    result = 31 * result + Double.hashCode(alpha);
    return result;
  }

  @Override
  public String toString() {
    return "[r=" + red + ",g=" + green + ",b=" + blue + "]";
  }
}
