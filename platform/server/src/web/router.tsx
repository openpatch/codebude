import { useEffect } from "react";
import { createBrowserRouter, useBlocker, useNavigation } from "react-router";
import { Layout, beginPage } from "./components/layout";
import { root, routeOf, routes, type Route } from "./routes";

interface Controller {
  visit: (route: Route) => Promise<void>;
  hasUnsavedTask: () => boolean;
  mayLeave: () => Promise<boolean>;
}

let router: ReturnType<typeof createBrowserRouter>;
export function navigate(address: string, replace: boolean) {
  const url = new URL(address, root);
  return router.navigate("/" + url.href.slice(root.href.length), { replace });
}

export function createRouter(controller: Controller) {
  function Application() {
    const navigation = useNavigation();
    const blocker = useBlocker(() => controller.hasUnsavedTask());
    useEffect(() => {
      if (blocker.state === "blocked") {
        void controller.mayLeave().then(leave => leave ? blocker.proceed() : blocker.reset());
      }
    }, [blocker]);
    return <>
      <Layout />
      {navigation.state === "loading" && <div className="pending" role="progressbar" />}
    </>;
  }
  // Serialize access to the editor and its save callbacks. A cancelled request
  // waiting behind a save must never open another project.
  let previous = Promise.resolve();
  const loader = ({ request }: { request: Request }) => {
    const route = routeOf(request.url);
    const current = previous.then(async () => {
      if (!request.signal.aborted && route) {
        beginPage(request);
        await controller.visit(route);
      }
      return null;
    });
    previous = current.then(() => {}, () => {});
    return current;
  };
  router = createBrowserRouter([{
    path: "/", Component: Application, HydrateFallback: () => null,
    children: [...routes, { path: "index.html" }, { path: "projects/index.html" }]
      .map(({ path }) => ({ path, loader, element: null, shouldRevalidate: () => true })),
  }], { basename: root.pathname });
  return router;
}
