import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, preloadInitialArea } from "./App.tsx";
import "./index.css";

await preloadInitialArea(location.pathname).catch(() => undefined);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App path={location.pathname} />
  </StrictMode>,
);
