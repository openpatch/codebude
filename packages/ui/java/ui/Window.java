package ui;

import java.util.ArrayList;
import ui.internal.UiHost;

/**
 * A window that holds UI components.
 *
 * Components stack vertically. Use {@link #addRow(Component...)} to group them horizontally.
 * Create a window, add components with {@link #add(Component)},
 * then call {@link #show()} to display it.
 *
 * <pre>
 * Window window = new Window("My Program", 400, 300);
 * window.add(new Label("Hello!"));
 * window.add(new Button("OK"));
 * window.show();
 * </pre>
 */
public class Window {
  private final int id;
  private final ArrayList<Component> components = new ArrayList<>();
  private String title;
  private boolean visible = false;
  private boolean closed;

  /**
   * Creates a window with a title and a size in pixels.
   *
   * @param title  the text in the title bar
   * @param width  the width in pixels
   * @param height the height in pixels
   */
  public Window(String title, int width, int height) {
    this.title = title;
    this.id = UiHost.createWindow(title, width, height);
  }

  /**
   * Adds a component to the window. Components appear stacked vertically
   * in the order they are added.
   */
  public void add(Component component) {
    if (component == null) throw new NullPointerException("The component is null.");
    if (closed) return;
    component.setWindow(this);
    components.add(component);
    UiHost.addToWindow(id, component.id);
  }

  /** Removes a component from this window's ownership list. */
  void remove(Component component) {
    components.remove(component);
  }

  /**
   * Adds a horizontal row of components. Text fields share the remaining
   * space, and the row wraps if the window is too narrow.
   *
   * <pre>window.addRow(input, send);</pre>
   */
  public void addRow(Component... components) {
    if (closed) return;
    int[] ids = new int[components.length];
    for (int i = 0; i < components.length; i++) {
      if (components[i] == null) throw new NullPointerException("The component is null.");
      ids[i] = components[i].id;
      components[i].setWindow(this);
      this.components.add(components[i]);
    }
    UiHost.addRow(id, ids);
  }

  /** Shows the window. */
  public void show() {
    if (closed) return;
    visible = true;
    UiHost.showWindow(id);
  }

  /** Hides the window. */
  public void hide() {
    visible = false;
    UiHost.hideWindow(id);
  }

  /** Returns whether the window is shown. */
  public boolean isVisible() {
    return visible;
  }

  /** Sets the text in the title bar. */
  public void setTitle(String title) {
    this.title = title;
    UiHost.setTitle(id, title);
  }

  /** Returns the text in the title bar. */
  public String getTitle() {
    return title;
  }

  /** Closes the window and frees its resources. */
  public void close() {
    if (closed) return;
    closed = true;
    visible = false;
    for (Component component : new ArrayList<>(components)) component.remove();
    components.clear();
    UiHost.destroy(id);
  }
}
