import java.io.*;
import java.nio.file.*;

class Parent implements Serializable {
    transient long ignored = 42;
    int kept = 7;
}

public class Serialization extends Parent {
    transient Object scratch = new Object();
    transient boolean dirty = true;
    double number = -0.0;
    Serialization self = this;
    static final Path FILE = Path.of("serialization.dat");

    static Object round(Object value, ObjectInputFilter filter) throws Exception {
        try (ObjectOutputStream out = new ObjectOutputStream(Files.newOutputStream(FILE))) {
            out.writeObject(value);
            out.flush();
            if (!Files.exists(FILE)) throw new IOException("missing after flush");
        }
        try (ObjectInputStream in = new ObjectInputStream(Files.newInputStream(FILE))) {
            if (filter != null) in.setObjectInputFilter(filter);
            return in.readObject();
        }
    }

    static void check(Object value, ObjectInputFilter filter) throws Exception {
        try {
            round(value, filter);
            System.out.println("accepted");
        } catch (InvalidClassException e) {
            System.out.println("rejected");
        }
    }

    public static void main(String[] args) throws Exception {
        Serialization s = (Serialization) round(new Serialization(), null);
        System.out.println(s.kept + " " + s.ignored + " " + s.dirty + " " + (s.scratch == null));
        System.out.println((s.self == s) + " " + (1 / s.number == Double.NEGATIVE_INFINITY));
        long[] longs = (long[]) round(new long[]{Long.MIN_VALUE, 9L, Long.MAX_VALUE}, null);
        for (long x : longs) System.out.println(x);
        double[] ds = (double[]) round(new double[]{Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY, -0.0}, null);
        for (double d : ds) System.out.println(1 / d);
        check(new Parent(), ObjectInputFilter.Config.createFilter("maxdepth=1;maxrefs=1"));
        check(s, ObjectInputFilter.Config.createFilter("maxdepth=1"));
        check(s, ObjectInputFilter.Config.createFilter("maxdepth=10"));
        check(s, ObjectInputFilter.Config.createFilter("!Serialization;*"));
        check(s, i -> i.serialClass() == null || (i.serialClass() == Serialization.class &&
                i.depth() == 1 && i.references() == 1 && i.streamBytes() > 0 && i.arrayLength() == -1)
                || i.serialClass() == Parent.class ? ObjectInputFilter.Status.ALLOWED : ObjectInputFilter.Status.REJECTED);
        check(new int[]{1}, i -> ObjectInputFilter.Status.REJECTED);
        check(new int[]{1}, i -> i.serialClass() == int[].class && (i.arrayLength() == -1 || i.arrayLength() == 1)
                ? ObjectInputFilter.Status.ALLOWED : ObjectInputFilter.Status.REJECTED);
        check(s, i -> i.serialClass() == null ? ObjectInputFilter.Status.REJECTED : ObjectInputFilter.Status.UNDECIDED);
        check(new int[]{1}, i -> i.arrayLength() == -1 ? ObjectInputFilter.Status.REJECTED : ObjectInputFilter.Status.ALLOWED);
        check(new Object[]{"a"}, i -> i.arrayLength() == 1 ? ObjectInputFilter.Status.REJECTED : ObjectInputFilter.Status.UNDECIDED);
        check(new int[]{1, 2}, ObjectInputFilter.Config.createFilter("maxarray=1"));
        check(new int[]{1}, ObjectInputFilter.Config.createFilter("maxarray=1;!*"));
    }
}
