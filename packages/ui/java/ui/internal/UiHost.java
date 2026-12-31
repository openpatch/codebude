package ui.internal;

import java.util.HashMap;
import java.util.Map;

/**
 * Bridge between the Java UI components and their browser host.
 *
 * The native methods are implemented by packages/ui/src/host.js. The
 * non-native methods are called by that host when a user clicks a button,
 * types into a text field, or changes a list selection.
 */
public final class UiHost {
  private static final Map<Integer, UiTarget> COMPONENTS = new HashMap<>();

  private UiHost() {}

  public static void register(int id, UiTarget target) {
    COMPONENTS.put(id, target);
    registerNative(id, target);
  }

  public static void unregister(int id) {
    COMPONENTS.remove(id);
    destroy(id);
  }

  /** Called by the host when a button is clicked. */
  public static void click(int id) {
    UiTarget target = COMPONENTS.get(id);
    if (target != null) target.clickFromHost();
  }

  /** Called by the host when a text field or text area changes. */
  public static void text(int id) {
    UiTarget target = COMPONENTS.get(id);
    if (target != null) target.textFromHost();
  }

  /** Called by the host when a list selection changes. */
  public static void select(int id, int index) {
    UiTarget target = COMPONENTS.get(id);
    if (target != null) target.selectFromHost(index);
  }

  private static native void registerNative(int id, Object target);

  // ---- component lifecycle ----
  public static native int createWindow(String title, int width, int height);
  public static native int createLabel(String text);
  public static native int createButton(String label);
  public static native int createTextField(String text, int columns);
  public static native int createTextArea(int rows, int columns, boolean editable);
  public static native int createList();
  public static native void destroy(int id);

  // ---- window ----
  public static native void setTitle(int id, String title);
  public static native void addToWindow(int windowId, int componentId);
  public static native void addRow(int windowId, int[] componentIds);
  public static native void showWindow(int id);
  public static native void hideWindow(int id);

  // ---- component properties ----
  public static native void setVisible(int id, boolean visible);
  public static native void setBounds(int id, int width, int height);

  // ---- label / button ----
  public static native void setText(int id, String text);

  // ---- text field / text area ----
  public static native String getText(int id);
  public static native void setEditable(int id, boolean editable);
  public static native void appendLine(int id, String line);

  // ---- list ----
  public static native void setItems(int id, String[] items);
  public static native void setSelectedIndex(int id, int index);
}
