import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { RouterProvider } from "react-router/dom";
import { Layout } from "./components/layout";
import { createRouter } from "./router";

const root = createRoot(document.getElementById("start")!);
// Login and first-run setup can change the initial address before routing.
flushSync(() => root.render(<Layout />));
const controller = await import("./app.js");
flushSync(() => root.render(null));
const router = createRouter(controller);
await new Promise<void>(resolve => {
  if (router.state.initialized) return resolve();
  const unsubscribe = router.subscribe(state => {
    if (state.initialized) {
      unsubscribe();
      resolve();
    }
  });
});
flushSync(() => root.render(<RouterProvider router={router} />));
await controller.ready();
