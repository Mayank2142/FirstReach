import { useState, type FormEvent } from "react";
import { createUserWithEmailAndPassword, GoogleAuthProvider, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { authErrorMessage, firebaseAuth } from "../services/auth";
import { Link } from "../ui/navigation";

type Mode = "signin" | "signup" | "reset";

const labels: Record<Mode, string> = {
  signin: "Sign in",
  signup: "Create an account",
  reset: "Reset your password",
};

export function Login() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resetSent, setResetSent] = useState(false);

  function changeMode(next: Mode) {
    setMode(next);
    setPassword("");
    setError("");
    setResetSent(false);
  }

  async function authenticate(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      setError(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const auth = firebaseAuth;
    const address = email.trim();
    if (!auth || busy) return;
    if (mode === "reset") {
      void authenticate(async () => {
        try {
          await sendPasswordResetEmail(auth, address);
        } catch (error) {
          if (!(error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found")) throw error;
        }
        setResetSent(true);
      });
    } else {
      const submitCredentials = mode === "signup" ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
      void authenticate(() => submitCredentials(auth, address, password));
    }
  }

  function continueWithGoogle() {
    const auth = firebaseAuth;
    if (!auth || busy) return;
    void authenticate(() => signInWithPopup(auth, new GoogleAuthProvider()));
  }

  return <section className="panel content-panel login-panel" aria-labelledby="login-heading">
    <h1 id="login-heading">{labels[mode]}</h1>
    {firebaseAuth ? <>
      {mode !== "reset" && <>
        <button className="button secondary login-google" type="button" disabled={busy} onClick={continueWithGoogle}>
          Continue with Google
        </button>
        <p className="login-divider">or use email</p>
      </>}
      <form className="login-form" onSubmit={submit}>
        <label className="field"><span>Email address</span>
          <input type="email" value={email} autoComplete="email" required disabled={busy}
            onChange={(event) => { setEmail(event.target.value); setResetSent(false); }} />
        </label>
        {mode !== "reset" && <label className="field"><span>Password</span>
          <input type="password" value={password} autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={mode === "signup" ? 6 : undefined} required disabled={busy}
            onChange={(event) => setPassword(event.target.value)} />
        </label>}
        <button className="button primary" type="submit" disabled={busy || resetSent}>
          {mode === "reset" ? "Send reset email" : labels[mode]}
        </button>
      </form>
      {busy && <p role="status">Please wait.</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      {resetSent && <p className="notice" role="status">If an account exists for this email, you'll receive a password reset link.</p>}
      <div className="login-options">
        {mode === "signin" ? <>
          <button type="button" className="button text-button" disabled={busy} onClick={() => changeMode("reset")}>Forgot password?</button>
          <button type="button" className="button text-button" disabled={busy} onClick={() => changeMode("signup")}>Create an account</button>
        </> : <button type="button" className="button text-button" disabled={busy} onClick={() => changeMode("signin")}>Back to sign in</button>}
      </div>
    </> : <p className="notice" role="status">Firebase sign-in is not configured for this build.</p>}
    <Link to="/background" className="button text-button">Continue as guest</Link>
  </section>;
}
