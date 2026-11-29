import { ApolloError, gql, useMutation } from "@apollo/client";
import { WarningCircleIcon as AlertCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { CheckCircleIcon as CheckCircle2 } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { SpinnerGapIcon as Loader2 } from "@phosphor-icons/react/dist/csr/SpinnerGap";
import { EnvelopeSimpleIcon as Mail } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import { useState } from "react";
import { Link } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { useDocumentTitle } from "../lib/useDocumentTitle";

const REQUEST_PASSWORD_RESET = gql`
  mutation RequestPasswordReset($input: RequestPasswordResetInput!) {
    requestPasswordReset(input: $input)
  }
`;

export default function ForgotPasswordPage() {
  useDocumentTitle("Reset Password");
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [requestPasswordReset, { loading }] = useMutation(REQUEST_PASSWORD_RESET);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFieldError(null);
    setFormError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldError("Email is required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFieldError("Please enter a valid email address.");
      return;
    }

    try {
      await requestPasswordReset({ variables: { input: { email: trimmedEmail } } });
      setSent(true);
    } catch (error) {
      setFormError(normalizeError(error));
    }
  };

  return (
    <Layout>
      <div className="auth-shell">
        <div className="auth-centered">
          <div className="card auth-card" aria-label="Password reset request">
            <div className="card-body">
              <form className="stack" onSubmit={handleSubmit} noValidate>
                <h1 className="auth-heading">Reset your password</h1>
                <p className="hint auth-subtext">Enter your account email and we will send a secure reset link.</p>

                <div className="field">
                  <label htmlFor="reset-email">Email</label>
                  <div className={`input-with-icon${fieldError ? " input-error" : ""}`}>
                    <Mail size={16} />
                    <input
                      id="reset-email"
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        if (fieldError) setFieldError(null);
                      }}
                      placeholder="you@example.com"
                      autoComplete="email"
                      disabled={loading || sent}
                      aria-invalid={!!fieldError}
                      aria-describedby={fieldError ? "reset-email-error" : undefined}
                    />
                  </div>
                  {fieldError && (
                    <p id="reset-email-error" className="field-error" aria-live="polite">
                      {fieldError}
                    </p>
                  )}
                </div>

                {sent && (
                  <p className="hint success" aria-live="polite">
                    <CheckCircle2 size={14} /> If an account exists, a reset link is on the way.
                  </p>
                )}
                {formError && (
                  <p className="hint error" aria-live="polite">
                    <AlertCircle size={14} /> {formError}
                  </p>
                )}

                <button type="submit" className="primary full-width" disabled={loading || sent}>
                  Send reset link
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
  if (error instanceof ApolloError) return error.message || "Unable to request reset link.";
  if (error instanceof Error) return error.message;
  return "Unable to request reset link.";
}
