import zeichnen.*;

/** A ball that reacts to typed keys on a Tastenflaeche. */
public class BeweglicherBall extends Oval implements SteuerbaresObjekt {
  public BeweglicherBall(int x, int y) {
    super(x, y, 50, 50, true, "rot");
  }

  @Override
  public void reagiereAufTaste(char taste) {
    int x = getXKoord(), y = getYKoord();
    switch (Character.toLowerCase(taste)) {
      case 'a': x -= 40; break;
      case 'd': x += 40; break;
      case 'w': y -= 40; break;
      case 's': y += 40; break;
      default: return;
    }
    if (x < 0) x = 0;
    if (x > 750) x = 750;
    if (y < 0) y = 0;
    if (y > 550) y = 550;
    setzeXKoord(x);
    setzeYKoord(y);
  }
}
