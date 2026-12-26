import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./styles.css";
import "./styles/chapter3.css";
import { installAudioMaster } from "./game/audioMaster";

// final release hotfix: the global mute hooks go in before anything can play
installAudioMaster();

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("앱을 표시할 #root 요소를 찾을 수 없습니다.");
}

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
