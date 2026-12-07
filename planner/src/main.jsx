import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Planner from "./app/Planner.jsx";
import { readPlannerTheme } from "./app/usePlannerStorage.js";
import AccountPage from "./features/auth/account-page.jsx";
import "./app/styles.css";

const path = window.location.pathname.replace(/\/$/, "");
const isAccountPage = path === "/login" || path === "/signup";
const signingUp = path === "/signup";

if (isAccountPage) {
  document.title = `${signingUp ? "회원가입" : "로그인"} · 계획해요`;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {isAccountPage ? <AccountPage signingUp={signingUp} theme={readPlannerTheme()} /> : <Planner />}
  </StrictMode>,
);
