import { useEffect, useState } from "react";
import Icon from "../../shared/ui/icons";
import { accountRequest } from "./account-api";

export default function AccountActions() {
  const [user, setUser] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    accountRequest("me", {signal: controller.signal}).then(({user}) => {
      if (!controller.signal.aborted) setUser(user);
    }).catch(() => {
      // The local planner can open while the API is offline.
    });
    return () => controller.abort();
  }, []);

  async function logout() {
    setError("");
    setSigningOut(true);
    try {
      await accountRequest("logout", {body: {}});
      setUser(null);
    } catch (error) {
      setError(error.message);
    } finally {
      setSigningOut(false);
    }
  }

  return user ? <div className="account-session">
    <span className="account-name" title={user.displayName}>{user.displayName}</span>
    <button type="button" className="small-btn" disabled={signingOut} onClick={logout}>로그아웃</button>
    {error && <p className="form-error account-session-error" role="alert">{error}</p>}
  </div> : <a href="/login" className="small-btn account-entry" aria-label="로그인">
    <Icon name="user" size={18}/><span>로그인</span>
  </a>;
}
