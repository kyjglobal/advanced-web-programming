import { useState } from "react";
import Icon from "../../shared/ui/icons";
import { accountRequest } from "./account-api";
import { notifyAccountChange } from "./account-session";
import "./account-page.css";

export default function AccountPage({signingUp, theme}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const registered = !signingUp && new URLSearchParams(window.location.search).get("registered") === "1";
  const heading = signingUp ? "회원가입" : "로그인";

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    const fields = event.currentTarget.elements;
    if (signingUp && fields.password.value !== fields.confirmPassword.value) {
      setMismatch(true);
      fields.confirmPassword.focus();
      return;
    }
    const body = {email: fields.email.value, password: fields.password.value};
    if (signingUp) body.displayName = fields.displayName.value;
    setError("");
    setSubmitting(true);
    try {
      await accountRequest(signingUp ? "register" : "login", {body});
      if (!signingUp) notifyAccountChange();
      window.location.replace(signingUp ? "/login?registered=1" : "/");
    } catch (error) {
      setError(error.message);
      setSubmitting(false);
    }
  }

  return <div className="shell account-page" data-theme={theme}>
    <header className="account-header">
      <a className="brand" href="/" aria-label="계획해요 플래너로 돌아가기">
        <span className="brand-icon"><Icon name="logo" size={21}/></span><strong>계획해요</strong>
      </a>
    </header>
    <main className="account-main">
      <section className="account-card" aria-labelledby="account-title">
        <h1 id="account-title">{heading}</h1>
        {registered && <p className="account-status" role="status">가입이 완료됐어요. 이제 로그인해 주세요.</p>}
        <form className="editor-form account-form" method="post" onSubmit={submit} onInput={() => {
          setMismatch(false);
          setError("");
        }}>
          {signingUp && <label>이름
            <input name="displayName" autoComplete="name" required maxLength={60}/>
          </label>}
          <label>이메일 아이디
            <input name="email" type="email" autoComplete="username" required/>
          </label>
          <label>비밀번호
            <input name="password" type="password" autoComplete={signingUp ? "new-password" : "current-password"}
              required minLength={signingUp ? 15 : undefined} maxLength={128}
              aria-describedby={signingUp ? "account-password-hint" : undefined}/>
            {signingUp && <small id="account-password-hint" className="account-status">15~128자로 입력해 주세요.</small>}
          </label>
          {signingUp && <label>비밀번호 확인
            <input name="confirmPassword" type="password" autoComplete="new-password" required maxLength={128}
              aria-invalid={mismatch || undefined} aria-describedby={mismatch ? "account-password-error" : undefined}/>
          </label>}
          {mismatch && <p className="form-error" id="account-password-error" role="alert">비밀번호가 일치하지 않아요.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={submitting}>{submitting ? "처리 중…" : heading}</button>
        </form>
        <div className="account-switch">
          <span>{signingUp ? "이미 계정이 있나요?" : "처음 사용하시나요?"}</span>
          <a href={signingUp ? "/login" : "/signup"}>{signingUp ? "로그인" : "회원가입"}</a>
        </div>
      </section>
    </main>
  </div>;
}
