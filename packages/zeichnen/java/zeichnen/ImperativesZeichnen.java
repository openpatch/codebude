package zeichnen;

/** Static, imperative drawing API for small programs. */
public final class ImperativesZeichnen {
  private static ImperativeZeichenflaeche meineFlaeche;

  public ImperativesZeichnen() {}

  public static void starteZeichenflaeche() {
    meineFlaeche = new ImperativeZeichenflaeche();
  }

  private static ImperativeZeichenflaeche flaeche() {
    if (meineFlaeche == null) throw new NullPointerException("Es gibt noch keine Zeichenfläche: zuerst starteZeichenflaeche() aufrufen.");
    return meineFlaeche;
  }

  public static void zeichneWas() {
    flaeche().zeichneRechteck(100, 200, 200, 50, true, "pink");
  }

  public static void zeichneRechteck(int x, int y, int width, int height, boolean filled, String color) {
    flaeche().zeichneRechteck(x, y, width, height, filled, color);
  }

  public static void zeichneRechteck(int x, int y, int width, int height, boolean filled) {
    zeichneRechteck(x, y, width, height, filled, "schwarz");
  }

  public static void zeichneOval(int x, int y, int width, int height, boolean filled, String color) {
    flaeche().zeichneOval(x, y, width, height, filled, color);
  }

  public static void zeichneOval(int x, int y, int width, int height, boolean filled) {
    zeichneOval(x, y, width, height, filled, "schwarz");
  }

  public static void zeichnePunkt(int x, int y) {
    flaeche().zeichneOval(x - 2, y - 2, 4, 4, true, "schwarz");
  }

  public static void zeichneDreieck(int x1, int y1, int x2, int y2, int x3, int y3, boolean filled, String color) {
    flaeche().zeichneDreieck(x1, y1, x2, y2, x3, y3, filled, color);
  }

  public static void zeichneDreieck(int x1, int y1, int x2, int y2, int x3, int y3, boolean filled) {
    zeichneDreieck(x1, y1, x2, y2, x3, y3, filled, "schwarz");
  }

  public static void zeichneLinie(int x, int y, int xEnd, int yEnd, String color) {
    flaeche().zeichneLinie(x, y, xEnd, yEnd, color);
  }

  public static void zeichneLinie(int x, int y, int xEnd, int yEnd) {
    zeichneLinie(x, y, xEnd, yEnd, "schwarz");
  }

  public static void warte(int dauer) {
    if (dauer < 0) throw new RuntimeException("timeout value is negative");
    try {
      Thread.sleep(dauer);
    } catch (InterruptedException ignored) {
      // The browser host uses cooperative threads; interruption is a no-op there.
    }
  }
}
