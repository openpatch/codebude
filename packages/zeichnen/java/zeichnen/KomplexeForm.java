package zeichnen;

import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;

/** A form whose figures are obtained from parameterless methods of its subclass. */
public class KomplexeForm implements ZeichnendesObjekt {
  protected ArrayList<Figur> meineFiguren = new ArrayList<>();

  public KomplexeForm() {}

  protected void updateByMethods() {
    ArrayList<Method> methods = new ArrayList<>();
    for (Method method : getClass().getMethods()) {
      if (method.getParameterCount() == 0 && !Modifier.isStatic(method.getModifiers())
          && Figur.class.isAssignableFrom(method.getReturnType())) methods.add(method);
    }
    ArrayList<Class<?>> classes = new ArrayList<>();
    for (Class<?> c = getClass(); c != null; c = c.getSuperclass()) classes.add(0, c);
    meineFiguren = new ArrayList<>();
    for (Class<?> c : classes) {
      ArrayList<Method> own = new ArrayList<>();
      for (Method method : methods) if (method.getDeclaringClass().equals(c)) own.add(method);
      own.sort((a, b) -> a.getName().compareTo(b.getName()));
      for (Method method : own) {
        try {
          // Nulls stay in the list, as in the online implementation; drawing skips them.
          meineFiguren.add((Figur) method.invoke(this, new Object[0]));
        } catch (Exception e) {
          throw new RuntimeException(e.getMessage());
        }
      }
    }
    if (meineFiguren.isEmpty()) System.out.println("Es gibt nichts zu zeichnen. Bitte prüfen, ob die Unterklasse(n) von KomplexeForm die Getter bereitstellen!");
  }

  @Override
  public void setFlaeche(Zeichenflaeche frame) {
    updateByMethods();
    for (Figur figure : meineFiguren) if (figure != null) figure.setFlaeche(frame);
  }

  @Override
  public void zeichneDich() {
    updateByMethods();
    for (Figur figure : meineFiguren) if (figure != null) figure.zeichneDich();
  }

  public void setzeSichtbar(boolean sichtbar) {
    updateByMethods();
    for (Figur figure : meineFiguren) if (figure != null) figure.setzeSichtbar(sichtbar);
  }

  @Override
  public String toString() {
    updateByMethods();
    StringBuilder result = new StringBuilder("class ").append(getClass().getName());
    for (Figur figure : meineFiguren) result.append("\n * ").append(figure).append(" *");
    return result.toString();
  }
}
