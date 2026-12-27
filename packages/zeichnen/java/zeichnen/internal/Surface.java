package zeichnen.internal;

/** The part of a drawing surface that the browser host can call back into. */
public interface Surface {
  void paintFromHost();

  default void tickFromHost() {}

  default void keyFromHost(char key) {}
}
