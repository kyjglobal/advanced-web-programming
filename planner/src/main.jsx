import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Planner from "./app/Planner.jsx";
import "./app/styles.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Planner />
  </StrictMode>,
);
