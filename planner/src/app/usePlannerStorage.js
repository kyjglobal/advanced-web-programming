import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../features/auth/account-api";
import { STORAGE_KEY, emptyPlan, examplePlan, readPlan } from "./planner-data";

const THEME_KEY = "gyeol-theme";

export function readPlannerTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function usePlannerStorage(today, user, initialSnapshot) {
  const accountId = user?.id;
  const [data, setData] = useState(() => {
    if (accountId) return initialSnapshot.plan ?? emptyPlan();
    try {
      return readPlan(localStorage.getItem(STORAGE_KEY), today);
    } catch {
      return examplePlan(today);
    }
  });
  const [theme, setTheme] = useState(readPlannerTheme);
  const [saved, setSaved] = useState(accountId ? data : null);
  const [revision, setRevision] = useState(initialSnapshot?.revision ?? 0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [localSaveFailed, setLocalSaveFailed] = useState(false);
  const inFlight = useRef(false);
  const unsaved = Boolean(accountId && data !== saved);

  useEffect(() => {
    if (accountId) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setSaved(data);
      setLocalSaveFailed(false);
    } catch {
      setLocalSaveFailed(true);
    }
  }, [accountId, data]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage may be unavailable in a restricted browser.
    }
  }, [theme]);

  useEffect(() => {
    if (!unsaved || saving || inFlight.current || saveError) return;
    inFlight.current = true;
    setSaving(true);
    apiRequest("plan", {method: "PUT", accountId, body: {plan: data, revision}}).then((result) => {
      setRevision(result.revision);
      setSaved(data);
    }).catch(setSaveError).finally(() => {
      inFlight.current = false;
      setSaving(false);
    });
  }, [accountId, data, revision, saveError, saving, unsaved]);

  useEffect(() => {
    if (!unsaved) return;
    function warnBeforeLeaving(event) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [unsaved]);

  return {data, setData, theme, setTheme, saved, localSaveFailed,
    saving: unsaved && !saveError, saveError, retrySave: () => setSaveError(null)};
}
