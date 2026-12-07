import { useState } from "react";
import Icon from "../../shared/ui/icons";
import { accountRequest } from "./account-api";
import { notifyAccountChange } from "./account-session";

export default function AccountActions({user, onLogout, savePending = false}) {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setError("");
    setSigningOut(true);
    try {
      await accountRequest("logout", {body: {}, accountId: user.id});
      onLogout();
      notifyAccountChange();
    } catch (error) {
      setError(error.message);
    } finally {
      setSigningOut(false);
    }
  }

  return user ? <div className="account-session">
    <span className="account-name" title={user.displayName}>{user.displayName}</span>
    <button type="button" className="small-btn" disabled={signingOut || savePending} onClick={logout}>로그아웃</button>
    {error && <p className="form-error account-session-error" role="alert">{error}</p>}
  </div> : <a href="/login" className="small-btn account-entry" aria-label="로그인">
    <Icon name="user" size={18}/><span>로그인</span>
  </a>;
}
