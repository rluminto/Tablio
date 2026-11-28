import { ApolloError, gql, useMutation, useQuery } from "@apollo/client";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, UserRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
        emailVerified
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
        emailVerified
      }
    }
  }
`;

const REQUEST_EMAIL_VERIFICATION = gql`
  mutation RequestEmailVerification {
    requestEmailVerification
  }
`;

export const APP_CAPABILITIES = gql`
  query AppCapabilities {
    appCapabilities { accountEmailEnabled }
  }
`;

const START_DEMO = gql`
  mutation StartDemo {
    startDemo { token }
  }
`;

export default function AuthPage() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string; name?: string }>({});
  const { user, loading: meLoading, isAuthenticated, login, logout, refetchUser } = useAuth();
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
    setFieldErrors({});
    setShowPassword(false);
  }, [mode]);

  const [signUp, { loading: signUpLoading }] = useMutation(SIGN_UP);
  const [signIn, { loading: signInLoading }] = useMutation(SIGN_IN);
  const [startDemo, { loading: demoLoading }] = useMutation<{ startDemo: { token: string } }>(START_DEMO);
  const { data: capabilities, loading: capabilitiesLoading } = useQuery<{
    appCapabilities: { accountEmailEnabled: boolean };
  }>(APP_CAPABILITIES);
  const accountEmailEnabled = capabilities?.appCapabilities.accountEmailEnabled !== false;
  const [requestEmailVerification, { loading: verificationLoading }] = useMutation(REQUEST_EMAIL_VERIFICATION, {
    onCompleted: () => {
      addToast("success", "Verification email sent.");
      refetchUser();
    },
    onError: (error) => setFormError(normalizeError(error)),
  });

  const isBusy = signUpLoading || signInLoading || verificationLoading || demoLoading;

  const handleStartDemo = async () => {
    setFormError(null);
    try {
      const { data } = await startDemo();
      if (!data?.startDemo.token) throw new Error("Couldn't open the demo. Try again.");
      login(data.startDemo.token);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setFormError(normalizeError(err));
    }
  };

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
    setFieldErrors({});

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();
    const nextFieldErrors: { email?: string; password?: string; name?: string } = {};

    if (!trimmedEmail) {
      nextFieldErrors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextFieldErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      nextFieldErrors.password = "Password is required.";
    } else if (mode === "signUp" && password.length < 8) {
      nextFieldErrors.password = "Password must be at least 8 characters.";
    }

    if (trimmedName.length > 80) {
      nextFieldErrors.name = "Name must be 80 characters or fewer.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setFormError("Please fix the highlighted fields.");
      return;
    }

    try {
      if (mode === "signUp") {
        const result = await signUp({ variables: { input: { email: trimmedEmail, password, ...(trimmedName ? { name: trimmedName } : {}) } } });
        const newToken = result.data?.signUp?.token;
        if (!newToken) {
          throw new Error("No token returned. Please try again.");
        }
        login(newToken);
        addToast("success", "Account created. Check your email to verify it.");
        navigate(redirectTo);
        return;
      }

      const result = await signIn({ variables: { input: { email: trimmedEmail, password } } });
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
                  {!user.emailVerified && accountEmailEnabled ? (
                    <div className="auth-notice" role="status">
                      <p className="hint">Email verification is pending.</p>
                      <button
                        type="button"
                        className="ghost full-width"
                        onClick={() => requestEmailVerification()}
                        disabled={isBusy}
                      >
                        Send verification email
                        {verificationLoading && <Loader2 className="spin" size={16} />}
                      </button>
                    </div>
                  ) : user.emailVerified ? (
                    <p className="hint success" aria-live="polite">
                      <CheckCircle2 size={14} /> Email verified
                    </p>
                  ) : null}
                  <button type="button" className="ghost full-width" onClick={handleSignOut}>
                    Sign out
                  </button>
                </div>
              ) : (
                <form className="stack" onSubmit={handleSubmit} noValidate>
                  <h2 className="auth-heading">
                    {!accountEmailEnabled ? "Try Tablio" : mode === "signUp" ? "Create your account" : "Welcome back"}
                  </h2>
                  <p className="hint auth-subtext">
                    {!accountEmailEnabled
                      ? "Explore a private workspace with sample bills."
                      : mode === "signUp" ? "Start splitting bills in seconds" : "Sign in to continue"}
                  </p>

                  <button
                    type="button"
                    className={`${accountEmailEnabled ? "ghost" : "primary"} full-width`}
                    onClick={handleStartDemo}
                    disabled={isBusy || meLoading}
                  >
                    {demoLoading ? "Opening demo…" : "Try demo account"}
                  </button>

                  <div className="field">
                    <label htmlFor="email">Email</label>
                    <div className={`input-with-icon${fieldErrors.email ? " input-error" : ""}`}>
                      <Mail size={16} />
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                        }}
                        placeholder="you@example.com"
                        autoComplete="email"
                        required
                        disabled={isBusy}
                        aria-invalid={!!fieldErrors.email}
                        aria-describedby={fieldErrors.email ? "email-error" : undefined}
                      />
                    </div>
                    {fieldErrors.email && (
                      <p id="email-error" className="field-error" aria-live="polite">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="password">Password</label>
                    <div className={`input-with-icon${fieldErrors.password ? " input-error" : ""}`}>
                      <Lock size={16} />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                        }}
                        placeholder={mode === "signUp" ? "Minimum 8 characters" : "Your password"}
                        autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                        required
                        disabled={isBusy}
                        aria-invalid={!!fieldErrors.password}
                        aria-describedby={fieldErrors.password ? "password-error" : undefined}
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
                    {fieldErrors.password && (
                      <p id="password-error" className="field-error" aria-live="polite">
                        {fieldErrors.password}
                      </p>
                    )}
                  </div>

                  {mode === "signUp" && (
                    <div className="field">
                      <label htmlFor="name">Name <span className="hint">(optional)</span></label>
                      <div className={`input-with-icon${fieldErrors.name ? " input-error" : ""}`}>
                        <UserRound size={16} />
                        <input
                          id="name"
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
                          }}
                          placeholder="Your display name"
                          autoComplete="name"
                          disabled={isBusy}
                          maxLength={80}
                          aria-invalid={!!fieldErrors.name}
                          aria-describedby={fieldErrors.name ? "name-error" : undefined}
                        />
                      </div>
                      {fieldErrors.name && (
                        <p id="name-error" className="field-error" aria-live="polite">
                          {fieldErrors.name}
                        </p>
                      )}
                    </div>
                  )}

                  {formError && (
                    <p className="hint error" aria-live="polite">
                      <AlertCircle size={14} /> {formError}
                    </p>
                  )}
                  <button type="submit" className={`${accountEmailEnabled ? "primary" : "ghost"} full-width`} disabled={isBusy}>
                    {buttonLabel}
                    {isBusy && <Loader2 className="spin" size={16} />}
                  </button>

                  {mode === "signIn" && !capabilitiesLoading && accountEmailEnabled && (
                    <Link className="auth-help-link" to="/auth/forgot-password">
                      Forgot password?
                    </Link>
                  )}

                  {!capabilitiesLoading && accountEmailEnabled && <p className="hint auth-switch">
                    {mode === "signUp" ? "Already have an account? " : "Don\u2019t have an account? "}
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setMode(mode === "signUp" ? "signIn" : "signUp")}
                      disabled={isBusy}
                    >
                      {mode === "signUp" ? "Sign in" : "Sign up"}
                    </button>
                  </p>}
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
