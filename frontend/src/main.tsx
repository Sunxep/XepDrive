import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyPreferencesToDocument, loadPreferences } from "./lib/preferences";
import "./index.css";

// Apply the palette before the first React paint so a dark app never flashes light.
applyPreferencesToDocument(loadPreferences());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
