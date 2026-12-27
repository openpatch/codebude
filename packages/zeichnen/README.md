# Zeichnen mit Java for Jaja

This package ports the online-ide `zeichnen`, `turtle` and `farbmanagment`
APIs to Jaja. It includes the small `java.awt.Graphics` and `java.awt.Color`
subset used by those APIs. Drawing is rendered on a shared stage canvas;
without a DOM, the host records drawing operations for headless tests.

```sh
npm install @code-bude/jaja-zeichnen
```

```js
import { Jaja } from "@code-bude/jaja";
import zeichnen from "@code-bude/jaja-zeichnen";

const jaja = new Jaja({ libraries: [zeichnen] });
```

The IDE `@code-bude/ide` already contains it. In a page, add the library to a
program with `libraries="zeichnen"`. The old packages are not imported
implicitly.

```java
import zeichnen.*;

Zeichenflaeche flaeche = new Zeichenflaeche(400, 300);
flaeche.fuegeHinzu(new Rechteck(20, 20, 100, 80, true, "rot"));
```

`Timerflaeche`, `Tastenflaeche`, `ImperativesZeichnen`, `KomplexeForm`,
`Objektinterpreter`, and the turtle classes are included. Callbacks from
painting, timers and keyboard input use Jaja's pausable method forms, so
learner methods can suspend and can be debugged.

## Color compatibility

The original online-ide supplied a default-package `Color`. A small
default-package subclass is included so existing `new Color(r, g, b)` examples
continue to compile. Packaged methods use and return `java.awt.Color`; Java
cannot make that return type assignable to the default-package subclass.
New code should therefore import `java.awt.Color` when it needs to store a
color returned by a packaged method.

This is a source port, not a JVM jar runner. The desktop jar's Swing/AWT
window implementation is not executed; the browser host supplies the drawing
surface instead.
