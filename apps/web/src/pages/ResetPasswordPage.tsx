import { ApolloError, gql, useMutation } from "@apollo/client";
import { WarningCircleIcon as AlertCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { CheckCircleIcon as CheckCircle2 } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { EyeIcon as Eye } from "@phosphor-icons/react/dist/csr/Eye";
import { EyeSlashIcon as EyeOff } from "@phosphor-icons/react/dist/csr/EyeSlash";
import { SpinnerGapIcon as Loader2 } from "@phosphor-icons/react/dist/csr/SpinnerGap";
import { LockSimpleIcon as Lock } from "@phosphor-icons/react/dist/csr/LockSimple";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { useDocumentTitle } from "../lib/useDocumentTitle";

const RESET_PASSWORD = gql`
  mutation ResetPassword($input: ResetPasswordInput!) {
    resetPassword(input: $input)
  }
`;

export default function ResetPasswordPage() {
  useDocumentTitle("Choose New Password");
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [resetPassword, { loading }] = useMutation(RESET_PASSWORD);

  const canSubmit = useMemo(() => token.length >= 32 && !complete && !loading, [complete, loading, token]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFieldError(null);
    setFormError(null);

    if (password.length < 8) {
      setFieldError("Password must be at least 8 characters.");
      return;
    }

    try {
      await resetPassword({ variables: { input: { token, password } } });
      setComplete(true);
    } catch (error) {
      setFormError(normalizeError(error));
    }
  };

  return (
    <Layout>
      <div className="auth-shell">
        <div className="auth-centered">
          <div className="card auth-card" aria-label="Choose a new password">
            <div className="card-body">
              <form className="stack" onSubmit={handleSubmit} noValidate>
                <h1 className="auth-heading">Choose a new password</h1>
                <p className="hint auth-subtext">
                  {token ? "Use a fresh password for your Tablio account." : "This reset link is missing a token."}
                </p>

                <div className="field">
                  <label htmlFor="new-password">New password</label>
                  <div className={`input-with-icon${fieldError ? " input-error" : ""}`}>
                    <Lock size={16} />
                    <input
                      id="new-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (fieldError) setFieldError(null);
                      }}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      disabled={!canSubmit}
                      aria-invalid={!!fieldError}
                      aria-describedby={fieldError ? "new-password-error" : undefined}
                    />
                    <button
                      type="button"
                      className="pw-toggle"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      tabIndex={-1}
                      disabled={!canSubmit}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {fieldError && (
                    <p id="new-password-error" className="field-error" aria-live="polite">
                      {fieldError}
                    </p>
                  )}
                </div>

                {complete && (
                  <p className="hint success" aria-live="polite">
                    <CheckCircle2 size={14} /> Password updated. You can sign in now.
                  </p>
                )}
                {formError && (
                  <p className="hint error" aria-live="polite">
                    <AlertCircle size={14} /> {formError}
                  </p>
                )}

                <button type="submit" className="primary full-width" disabled={!canSubmit}>
                  Update password
                  {loading && <Loader2 className="spin" size={16} />}
                </button>

                <Link className="auth-help-link" to="/auth">
                  Back to sign in
                </Link>
              </form>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

function normalizeError(error: unknown) {
  if (error instanceof ApolloError) {
    const message = error.graphQLErrors[0]?.message ?? error.message;
    return message || "Unable to update password.";
  }
  if (error instanceof Error) return error.message;
  return "Unable to update password.";
}
