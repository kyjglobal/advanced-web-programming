import { useEffect, useState } from "react";
import { accountRequest } from "./account-api";

const changeKey = "planner-account-changed";

export function notifyAccountChange() {
  try {
    localStorage.setItem(changeKey, crypto.randomUUID());
  } catch {
    // The same tab can still update its session without a storage event.
  }
}

export function useAccountSession() {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    let request;
    async function refresh() {
      request?.abort();
      const controller = request = new AbortController();
      try {
        const result = await accountRequest("me", {signal: controller.signal});
        if (!controller.signal.aborted) setUser(result.user);
      } catch {
        if (!controller.signal.aborted) setUser((current) => current === undefined ? null : current);
      }
    }

    function handleAccountChange(event) {
      if (event.key !== changeKey) return;
      setUser(undefined);
      void refresh();
    }

    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", handleAccountChange);
    return () => {
      request?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", handleAccountChange);
    };
  }, []);

  return {user, clearAccount: () => setUser(null)};
}
