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

  protected Component(int id, int width, int height) {
    this.id = id;
    this.width = width;
    this.height = height;
    UiHost.register(id, this);
  }

  /** Shows or hides the component. */
  public void setVisible(boolean visible) {
    this.visible = visible;
    UiHost.setVisible(id, visible);
  }

  /** Returns whether the component is shown. */
  public boolean isVisible() {
    return visible;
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
    UiHost.unregister(id);
  }
}
