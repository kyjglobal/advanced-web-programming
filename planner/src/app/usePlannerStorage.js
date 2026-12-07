import { useEffect, useState } from "react";
import { STORAGE_KEY, examplePlan, readPlan } from "./planner-data";

const THEME_KEY = "gyeol-theme";

export function readPlannerTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function usePlannerStorage(today) {
  const [data, setData] = useState(() => {
    try {
      return readPlan(localStorage.getItem(STORAGE_KEY), today);
    } catch {
      return examplePlan(today);
    }
  });
  const [theme, setTheme] = useState(readPlannerTheme);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage may be unavailable in a restricted browser.
    }
  }, [data, theme]);

  return {data, setData, theme, setTheme};
}
