package parity;

import java.nio.file.Path;
import org.openpatch.scratch.*;
import org.openpatch.scratch.drawing.*;
import org.openpatch.scratch.tiled.*;
import org.openpatch.scratch.ui.*;

/** Shaders, maps and the extensions, drawn like VisualProbe's scenes: once on the desktop, once in the browser. */
public class FeatureProbe extends Stage {
  private final VisualProbe.FrameSaver saver;
  private final String[] scenes = {
      "shader-sprite", "shader-demo", "shader-stage-light", "shader-stage-pixel", "shader-stage-blobby", "shader-time",
      "tiled-map", "tiled-spawn", "drawing", "bitmap-text", "ui", "nine-slice", "pen-canvas", "font", "particles-of-clones",
  };
  private int scene = -1;
  private int frames = 0;

  public FeatureProbe(VisualProbe.FrameSaver saver) {
    this.saver = saver;
    this.setColor(255, 255, 255);
  }

  @Override
  public void run() {
    this.frames++;
    if (this.scene < 0) {
      this.next();
    } else if (this.frames == 20) {
      this.saver.request(this.scenes[this.scene] + ".png");
    } else if (this.frames > 20 && !this.saver.isPending()) {
      this.next();
    }
  }

  private void next() {
    this.removeAll();
    this.getShaders().reset();
    this.getCamera().setPosition(0, 0);
    this.scene++;
    this.frames = 0;
    if (this.scene >= this.scenes.length) {
      Window.getInstance().exit();
      return;
    }
    this.build(this.scenes[this.scene]);
  }

  private Sprite cat(double x, String shader, String file) {
    Sprite s = new Sprite("slime", "slimeGreen");
    s.setSize(180);
    s.setPosition(x, 0);
    if (shader != null) {
      s.getShaders().add(shader, file);
      s.getShaders().switchTo(shader);
    }
    this.add(s);
    return s;
  }

  private Shader stageShader(String name) {
    this.cat(-100, null, null);
    this.cat(100, null, null).setTint(255, 120, 120);
    Shader s = this.getShaders().add(name, "demos/shader/" + name + ".frag");
    this.getShaders().switchTo(name);
    return s;
  }

  private void build(String name) {
    switch (name) {
      case "shader-sprite" -> {
        this.cat(-150, "grayscale", "reference/assets/grayscale.frag");
        this.cat(0, "invert", "reference/assets/invert.frag");
        this.cat(150, "pixelate", "reference/assets/pixelate.frag").getShaders().get("pixelate").set("blocks", 12.0);
      }
      case "shader-demo" -> {
        this.cat(-150, "halftone", "demos/shader/halftone.frag").getShaders().get("halftone").set("pixelsPerRow", 40.0);
        Shader neon = this.cat(0, "neon", "demos/shader/neon.frag").getShaders().get("neon");
        neon.set("brt", 0.4);
        neon.set("rad", 1);
        this.cat(150, "pixelate", "demos/shader/pixelate.frag").getShaders().get("pixelate").set("pixels", 20.0, 10.0);
      }
      case "shader-stage-light" -> this.stageShader("light").set("lights", new double[] {-100, 40, 1, 120, -20, 1}, 3);
      case "shader-stage-pixel" -> this.stageShader("pixel");
      case "shader-stage-blobby" -> {
        Shader s = this.stageShader("blobby");
        s.set("depth", 1.5);
        s.set("rate", 0.0);
      }
      case "shader-time" -> this.cat(0, "waves", "reference/assets/waves.frag");
      case "tiled-map" -> {
        TiledMap map = new TiledMap("demos/tiled/Level1.tmx", this);
        map.showLayer("Floor", Layer.BACKGROUND);
        map.showLayer("FloorObjects", Layer.BACKGROUND);
        map.showLayer("Walls", Layer.BACKGROUND);
        this.getCamera().setPosition(400, -300);
      }
      case "tiled-spawn" -> {
        TiledMap map = new TiledMap("reference/assets/tiled-data.tmx", this);
        for (Sprite s : map.spawn("Objects", TiledSpawnPlayer.class, TiledSpawnWall.class)) {
          if (s.getStage() == null) {
            this.add(s);
          }
        }
      }
      case "drawing" -> this.add(new Road());
      case "bitmap-text" -> {
        BitmapText t = new BitmapText("reference/assets/bitmap-font/%03d.png");
        t.showText("0123456789");
        t.setAlign(TextAlign.CENTER);
        t.setLetterSpacing(1);
        t.setSize(300);
        this.add(t);
      }
      case "ui" -> {
        Slider music = new Slider("Music", 0, 100, 40);
        music.setPosition(0, 100);
        Toggle full = new Toggle("Fullscreen", true);
        full.setPosition(0, 40);
        Choice level = new Choice("Difficulty", "Easy", "Normal", "Hard");
        level.setPosition(0, -20);
        TextField text = new TextField("Your name");
        text.setPosition(0, -80);
        Button done = new Button("Done");
        done.setPosition(0, -140);
        this.add(music);
        this.add(full);
        this.add(level);
        this.add(text);
        this.add(done);
        level.focus();
      }
      case "nine-slice" -> {
        Sprite panel = new Sprite("panel", "demos/ui/metalPanel_greenCorner.png");
        panel.setNineSlice(30, 25, 30, 70);
        panel.setWidth(400);
        panel.setHeight(260);
        this.add(panel);
      }
      case "pen-canvas" -> {
        Pen paint = this.pen("paint", new Color(240, 120, 0), 60);
        Pen ink = this.pen("ink", new Color(0, 0, 0), 4);
        line(ink, -200, 0, 200, 0);
        line(paint, -150, 0, 150, 0);
        paint.setErasing(true);
        paint.setSize(30);
        line(paint, 0, -60, 0, 60);
      }
      case "font" -> {
        Text t = new Text("Pixel font 123", -200, 40, 400);
        t.addFont("retro", "demos/tiled/assets/Retro Gaming.ttf");
        t.switchFont("retro");
        t.setTextSize(32);
        this.add(t);
      }
      case "particles-of-clones" -> {
        Sprite s = new Sprite("slime", "slimeBlue");
        s.setSize(30);
        for (int i = 0; i < 60; i++) {
          Sprite c = s.createClone();
          c.setPosition(Operators.cosOf(i * 24) * i * 3, Operators.sinOf(i * 24) * i * 2.5);
          c.setColorEffect(i * 4);
          c.setTransparency(i);
          this.add(c);
        }
      }
      default -> throw new IllegalStateException(name);
    }
  }

  private Pen pen(String canvas, Color color, double size) {
    Pen p = new Pen();
    this.add(p);
    p.setLayer(Layer.MAIN);
    p.setCanvas(canvas);
    p.setColor(color);
    p.setSize(size);
    return p;
  }

  private static void line(Pen p, double x1, double y1, double x2, double y2) {
    p.setPosition(x1, y1);
    p.down();
    p.setPosition(x2, y2);
    p.up();
  }

  static class Road extends DrawingSprite {
    @Override
    public void draw(Drawing drawing) {
      drawing.clip(0, 0, 320, 180);
      drawing.rectangle(0, 0, 320, 180, new Color(90, 170, 220));
      drawing.polygon(new double[] {-160, 160, 30, -30}, new double[] {-90, -90, 30, 30}, new Color(70, 70, 70));
      drawing.image("slimeGreen", 0, -50, 40, 30);
      drawing.noClip();
    }
  }

  static class TiledSpawnPlayer extends Sprite {
    TiledSpawnPlayer(MapObject object) {
      this.addCostume("slimeGreen");
      this.say(object.getProperty("message"));
    }
  }

  static class TiledSpawnWall extends Sprite {}

  public static void main(String[] args) {
    VisualProbe.FrameSaver saver = new VisualProbe.FrameSaver(Path.of(args[0]));
    Window.use(saver);
    new Window(480, 360).setStage(new FeatureProbe(saver));
  }
}
