package zeichnen;

import java.lang.reflect.Array;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;

/** Finds figures returned by public parameterless get-methods of an object. */
public final class Objektinterpreter {
  public Objektinterpreter() {}

  public static ZusammengesetzteForm interpretiere(Object object) {
    ArrayList<Figur> figures = objectToList(object);
    if (figures.isEmpty()) {
      System.out.println("Es wurde versucht ein Objekt hinzuzufuegen, bei dem es nichts zu zeichnen gibt. Eventuell wurden die get-Methoden vergessen bei: "
          + (object == null ? "null" : "class " + object.getClass().getName()));
      return null;
    }
    ZusammengesetzteForm form = new ZusammengesetzteForm(figures.size());
    for (int i = 0; i < figures.size(); i++) form.setzeTeil(i, figures.get(i));
    form.setzeBezeichnung(object.getClass().getName());
    return form;
  }

  public static ArrayList<Figur> objectToList(Object object) {
    ArrayList<Figur> result = new ArrayList<>();
    collect(object, new ArrayList<>(), result);
    return result;
  }

  private static void collect(Object object, ArrayList<Object> path, ArrayList<Figur> result) {
    if (!worthLookingInto(object) || containsIdentity(path, object)) return;
    path.add(object);
    try {
      for (Method method : getters(object)) {
        Object value;
        try {
          value = method.invoke(object, new Object[0]);
        } catch (Exception e) {
          throw new RuntimeException(e.getMessage());
        }
        if (value instanceof Figur figure) result.add(figure);
        else if (value != null && value.getClass().isArray()) {
          for (int i = 0; i < Array.getLength(value); i++) {
            Object entry = Array.get(value, i);
            if (entry instanceof Figur figure) result.add(figure);
            else collect(entry, path, result);
          }
        } else collect(value, path, result);
      }
    } finally {
      path.remove(path.size() - 1);
    }
  }

  private static boolean containsIdentity(ArrayList<Object> path, Object object) {
    for (Object entry : path) if (entry == object) return true;
    return false;
  }

  private static boolean worthLookingInto(Object object) {
    if (object == null || object instanceof Figur || object instanceof String || object instanceof Number
        || object instanceof Boolean || object instanceof Character) return false;
    if (object instanceof ZusammengesetzteForm || object instanceof KomplexeForm) return true;
    String name = object.getClass().getName();
    return !name.startsWith("java.") && !name.startsWith("javax.") && !name.startsWith("farbmanagment.") && !name.startsWith("turtle.");
  }

  private static ArrayList<Method> getters(Object object) {
    ArrayList<Method> result = new ArrayList<>();
    for (Method method : object.getClass().getMethods()) {
      String name = method.getName();
      if (!name.startsWith("get") || name.startsWith("getClass") || method.getParameterCount() != 0
          || Modifier.isStatic(method.getModifiers()) || method.getReturnType().getName().equals("void")) continue;
      result.add(method);
    }
    result.sort((a, b) -> a.getName().toLowerCase().compareTo(b.getName().toLowerCase()));
    return result;
  }
}
