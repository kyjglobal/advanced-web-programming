import { useState } from "react";
import Icon from "../../shared/ui/icons";
import "./account-page.css";

export default function AccountPage({signingUp, theme}) {
  const [status, setStatus] = useState("");
  const mismatch = status === "mismatch";
  const heading = signingUp ? "회원가입" : "로그인";

  function submit(event) {
    event.preventDefault();
    const fields = event.currentTarget.elements;
    if (signingUp && fields.password.value !== fields.confirmPassword.value) {
      setStatus("mismatch");
      fields.confirmPassword.focus();
      return;
    }
    setStatus("preview");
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
        <form className="editor-form account-form" method="post" onSubmit={submit} onInput={() => setStatus("")}>
          {signingUp && <label>이름
            <input name="displayName" autoComplete="name" required maxLength={60}/>
          </label>}
          <label>이메일 아이디
            <input name="email" type="email" autoComplete="username" required/>
          </label>
          <label>비밀번호
            <input name="password" type="password" autoComplete={signingUp ? "new-password" : "current-password"} required/>
          </label>
          {signingUp && <label>비밀번호 확인
            <input name="confirmPassword" type="password" autoComplete="new-password" required
              aria-invalid={mismatch || undefined} aria-describedby={mismatch ? "account-password-error" : undefined}/>
          </label>}
          {mismatch && <p className="form-error" id="account-password-error" role="alert">비밀번호가 일치하지 않아요.</p>}
          <button type="submit" className="primary">{heading}</button>
        </form>
        <p className="account-status" role="status">{status === "preview"
          ? "계정 서버를 연결하면 이 화면에서 계속할 수 있어요."
          : "계정 화면 미리보기입니다. 입력한 정보는 저장되지 않아요."}</p>
        <div className="account-switch">
          <span>{signingUp ? "이미 계정이 있나요?" : "처음 사용하시나요?"}</span>
          <a href={signingUp ? "/login" : "/signup"}>{signingUp ? "로그인" : "회원가입"}</a>
        </div>
      </section>
    </main>
  </div>;
}
