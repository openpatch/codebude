package zeichnen;

/** An object that reacts to keys on a Tastenflaeche. */
public interface SteuerbaresObjekt extends ZeichnendesObjekt {
  void reagiereAufTaste(char taste);
}
