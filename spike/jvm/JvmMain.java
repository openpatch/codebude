import java.io.*;
import java.lang.reflect.Proxy;
import org.openpatch.scratch.internal.platform.*;

/** The same scenes on a real JVM. */
public class JvmMain {
  public static void main(String[] args) throws Exception {
    Platform.install(new spike.SpikePlatform() {
      @Override public Pixmap decodeImage(byte[] b, String name) throws IOException {
        var i = javax.imageio.ImageIO.read(new ByteArrayInputStream(b));
        return new Pixmap(i.getWidth(), i.getHeight(), i.getRGB(0, 0, i.getWidth(), i.getHeight(), null, 0, i.getWidth()));
      }
    });
    spike.Harness.main(args);
  }
}
