package ui;

import ui.internal.UiHost;
import ui.internal.UiTarget;

/**
 * Base class of all UI components.
 *
 * A component has a size and can be shown or hidden. Components are added
 * to a {@link Window} with {@link Window#add(Component)}.
 */
public abstract class Component implements UiTarget {
  /** The id the browser host gave this component. */
  protected int id;
  private boolean visible = true;
  private int width;
  private int height;
  private Window window;
  private boolean removed;

  protected Component(int id, int width, int height) {
    this.id = id;
    this.width = width;
    this.height = height;
    UiHost.register(id, this);
  }

  /** Sets the window that owns this component, detaching it from its previous window. */
  void setWindow(Window window) {
    if (this.window == window) return;
    Window previous = this.window;
    this.window = window;
    if (previous != null) previous.remove(this);
  }

  /** Shows or hides the component. */
  public void setVisible(boolean visible) {
    if (removed) return;
    this.visible = visible;
    UiHost.setVisible(id, visible);
  }

  /** Returns whether the component is shown. */
  public boolean isVisible() {
    return !removed && visible;
  }

  /** Sets the width of the component in pixels. */
  public void setWidth(int width) {
    this.width = width;
    UiHost.setBounds(id, width, height);
  }

  /** Sets the height of the component in pixels. */
  public void setHeight(int height) {
    this.height = height;
    UiHost.setBounds(id, width, height);
  }

  /** Returns the width of the component in pixels. */
  public int getWidth() {
    return width;
  }

  /** Returns the height of the component in pixels. */
  public int getHeight() {
    return height;
  }

  /** Removes the component from its window and frees its resources. */
  public void remove() {
    if (removed) return;
    removed = true;
    visible = false;
    Window parent = window;
    window = null;
    if (parent != null) parent.remove(this);
    UiHost.unregister(id);
  }
}
