import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Planner from "./Planner.jsx";
import "./style.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Planner />
  </StrictMode>,
);
