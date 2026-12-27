/**
 * Compatibility name used by the original online-ide examples.
 *
 * New code may instead import java.awt.Color. Packaged API methods return
 * java.awt.Color; this subclass keeps the old `new Color(r, g, b)` syntax
 * working without making named packages depend on the default package.
 */
public class Color extends java.awt.Color {
  public Color(int red, int green, int blue) {
    super(red, green, blue);
  }

  public Color(int red, int green, int blue, double alpha) {
    super(red, green, blue, alpha);
  }

  public Color(int red, int green, int blue, int alpha) {
    super(red, green, blue, alpha);
  }
}
