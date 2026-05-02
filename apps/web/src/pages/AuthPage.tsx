import { ApolloError, gql, useMutation } from "@apollo/client";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, UserRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { useToast } from "../components/ui/Toast";
import { useAuth } from "../lib/auth-context";
import { useDocumentTitle } from "../lib/useDocumentTitle";

const SIGN_UP = gql`
  mutation SignUp($input: SignUpInput!) {
    signUp(input: $input) {
      token
      user {
        id
        email
        name
      }
    }
  }
`;

const SIGN_IN = gql`
  mutation SignIn($input: SignInInput!) {
    signIn(input: $input) {
      token
      user {
        id
        email
        name
      }
    }
  }
`;

export default function AuthPage() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const { user, loading: meLoading, isAuthenticated, login, logout } = useAuth();
  useDocumentTitle(mode === "signIn" ? "Sign In" : "Sign Up");
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? "/dashboard";

  // Redirect authenticated users to dashboard
  useEffect(() => {
    if (isAuthenticated && !meLoading) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, meLoading, navigate, redirectTo]);

  useEffect(() => {
    setFormError(null);
    setFormMessage(null);
    setShowPassword(false);
  }, [mode]);

  const [signUp, { loading: signUpLoading }] = useMutation(SIGN_UP);
  const [signIn, { loading: signInLoading }] = useMutation(SIGN_IN);

  const isBusy = signUpLoading || signInLoading;

  const passwordStrength = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score; // 0–5
  }, [password]);

  const strengthLabel = useMemo(() => {
    if (!password) return "";
    if (passwordStrength <= 1) return "Weak";
    if (passwordStrength <= 3) return "Fair";
    if (passwordStrength === 4) return "Good";
    return "Strong";
  }, [password, passwordStrength]);

  const strengthClass = useMemo(() => {
    if (passwordStrength <= 1) return "weak";
    if (passwordStrength <= 3) return "fair";
    if (passwordStrength === 4) return "good";
    return "strong";
  }, [passwordStrength]);

  const buttonLabel = useMemo(() => {
    if (isBusy) return "Working...";
    return mode === "signUp" ? "Create account" : "Sign in";
  }, [isBusy, mode]);

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setFormError(null);
    setFormMessage(null);

    if (!email || !password) {
      setFormError("Email and password are required.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }

    try {
      if (mode === "signUp") {
        const result = await signUp({ variables: { input: { email, password, name: name || null } } });
        const newToken = result.data?.signUp?.token;
        if (!newToken) {
          throw new Error("No token returned. Please try again.");
        }
        login(newToken);
        addToast("success", "Account created successfully!");
        navigate(redirectTo);
        return;
      }

      const result = await signIn({ variables: { input: { email, password } } });
      const newToken = result.data?.signIn?.token;
      if (!newToken) {
        throw new Error("Invalid email or password.");
      }
      login(newToken);
      addToast("success", "Signed in successfully!");
      navigate(redirectTo);
    } catch (err) {
      setFormError(normalizeError(err));
    }
  };

  const handleSignOut = () => {
    logout();
    addToast("info", "Signed out");
  };

  const helperText = formError;

  return (
    <Layout>
      <div className="auth-shell">
        <div className="auth-centered">
          <div className="card auth-card" aria-label="Authentication">
            <div className="card-body">
              {user ? (
                <div className="stack auth-stack">
                  <h2 className="auth-heading">Welcome back</h2>
                  <p className="hint auth-subtext">{user.name ?? user.email}</p>
                  <button type="button" className="ghost full-width" onClick={handleSignOut}>
                    Sign out
                  </button>
                </div>
              ) : (
                <form className="stack" onSubmit={handleSubmit} noValidate>
                  <h2 className="auth-heading">
                    {mode === "signUp" ? "Create your account" : "Welcome back"}
                  </h2>
                  <p className="hint auth-subtext">
                    {mode === "signUp" ? "Start splitting bills in seconds" : "Sign in to continue"}
                  </p>

                  <div className="field">
                    <label htmlFor="email">Email</label>
                    <div className={`input-with-icon${helperText ? " input-error" : ""}`}>
                      <Mail size={16} />
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        required
                        disabled={isBusy}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="password">Password</label>
                    <div className={`input-with-icon${helperText ? " input-error" : ""}`}>
                      <Lock size={16} />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                        required
                        disabled={isBusy}
                      />
                      <button
                        type="button"
                        className="pw-toggle"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        tabIndex={-1}
                        disabled={isBusy}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {mode === "signUp" && password.length > 0 && (
                      <div className="pw-strength" aria-live="polite">
                        <span className="sr-only">Password strength: {strengthLabel}</span>
                        <div className="pw-strength-segments" aria-hidden="true" style={{ display: 'flex', gap: '4px', flex: 1 }}>
                          {[1, 2, 3, 4, 5].map((i) => (
                            <div key={i} className={`pw-strength-segment ${i <= passwordStrength ? strengthClass : ""}`} />
                          ))}
                        </div>
                        <span className={`pw-strength-label ${strengthClass}`} aria-hidden="true">{strengthLabel}</span>
                      </div>
                    )}
                  </div>

                  {mode === "signUp" && (
                    <div className="field">
                      <label htmlFor="name">Name <span className="hint">(optional)</span></label>
                      <div className="input-with-icon">
                        <UserRound size={16} />
                        <input
                          id="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Your display name"
                          autoComplete="name"
                          disabled={isBusy}
                        />
                      </div>
                    </div>
                  )}

                  {helperText && (
                    <p className="hint error" aria-live="polite">
                      <AlertCircle size={14} /> {helperText}
                    </p>
                  )}
                  {formMessage && (
                    <p className="hint success" aria-live="polite">
                      <CheckCircle2 size={14} /> {formMessage}
                    </p>
                  )}

                  <button type="submit" className="primary full-width" disabled={isBusy || !email || !password}>
                    {buttonLabel}
                    {isBusy && <Loader2 className="spin" size={16} />}
                  </button>

                  <p className="hint auth-switch">
                    {mode === "signUp" ? "Already have an account? " : "Don\u2019t have an account? "}
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setMode(mode === "signUp" ? "signIn" : "signUp")}
                      disabled={isBusy}
                    >
                      {mode === "signUp" ? "Sign in" : "Sign up"}
                    </button>
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

function normalizeError(err: unknown): string {
  if (err instanceof ApolloError) {
    const gMessage = err.graphQLErrors[0]?.message;
    if (gMessage) return friendlyMessage(gMessage);
    if (err.networkError && "statusCode" in err.networkError && (err.networkError as { statusCode?: number }).statusCode === 401) {
      return "Invalid email or password.";
    }
    return friendlyMessage(err.message);
  }

  const message = (() => {
    if (!err) return null;
    if (typeof err === "string") return err;
    if (err instanceof Error) return err.message;
    if (typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
      return (err as { message: string }).message;
    }
    return null;
  })();

  if (!message) return "Something went wrong. Please try again.";
  return friendlyMessage(message);
}

function friendlyMessage(message: string): string {
  const cleaned = message.replace(/^GraphQL error:\s*/i, "").replace(/^Unexpected error value:\s*/i, "").trim();
  if (/invalid credentials|incorrect password|not found/i.test(cleaned)) return "Invalid email or password.";
  if (/unauthorized|forbidden|401|403/i.test(cleaned)) return "Please sign in again.";
  return cleaned || "Something went wrong. Please try again.";
}
