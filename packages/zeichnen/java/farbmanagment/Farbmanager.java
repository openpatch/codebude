package farbmanagment;

import java.awt.Color;

/** Translates between the German colour names and RGB colours. */
public final class Farbmanager {
  private static final String[] NAMES = {
      "schwarz", "blau", "zyan", "dunkelgrau", "grau", "gruen", "hellgrau",
      "magenta", "orange", "pink", "rot", "weiss", "gelb", "braun"
  };
  private static final int[][] RGB = {
      {0, 0, 0}, {0, 0, 255}, {0, 255, 255}, {64, 64, 64}, {128, 128, 128},
      {0, 255, 0}, {192, 192, 192}, {255, 0, 255}, {255, 200, 0}, {255, 175, 175},
      {255, 0, 0}, {255, 255, 255}, {255, 255, 0}, {139, 69, 19}
  };

  public Farbmanager() {}

  public static Color gibFarbe(String text) {
    if (text != null) {
      String wanted = text.toLowerCase();
      for (int i = 0; i < NAMES.length; i++) {
        if (NAMES[i].equals(wanted)) return new Color(RGB[i][0], RGB[i][1], RGB[i][2]);
      }
    }
    return new Color(0, 0, 0);
  }

  public static String gibFarbname(Color farbe) {
    if (farbe == null) return "schwarz";
    for (int i = 0; i < NAMES.length; i++) {
      if (farbe.red == RGB[i][0] && farbe.green == RGB[i][1] && farbe.blue == RGB[i][2]) return NAMES[i];
    }
    return "[r=" + farbe.red + ",g=" + farbe.green + ",b=" + farbe.blue + "]";
  }
}
