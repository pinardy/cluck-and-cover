import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/index.css";

// Offline support when served from a real origin. On a single-file preview there is no sw.js; the rejection is ignored.
if (import.meta.env.PROD && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
  // The service worker says so when it has fetched a newer copy of the app than the one on screen.
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "cc-update") window.dispatchEvent(new Event("cc-update"));
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
