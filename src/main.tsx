import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/cairo";
import "./index.css";
import App from "./App";

// الوضع الليلي هو الافتراضي. نطبّق الثيم المحفوظ قبل أول رسم لتجنّب وميض الألوان.
try {
  const savedTheme = localStorage.getItem("alg.theme");
  document.documentElement.classList.toggle("dark", savedTheme !== "light");
} catch {
  document.documentElement.classList.add("dark");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
