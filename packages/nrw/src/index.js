import { create as createClassroom } from "./classroom.js";
import { createDatabase } from "./database.js";

/** @type {import("@code-bude/jaja").Library} */
export default {
  name: "nrw",
  manifest: new URL("./manifest.json", import.meta.url),
  sources: new URL("./sources.json", import.meta.url),
  part: new URL("./part.js", import.meta.url),
  needsPart: js => js.includes("nrw.DatabaseConnector.open"),
  create(session) {
    const classroom = createClassroom(session);
    const database = createDatabase(session, async () => (await import("./part.js")).source);
    return {
      natives: { ...classroom.natives, ...database.natives },
      end() {
        classroom.end?.();
        database.end();
      },
    };
  },
};
