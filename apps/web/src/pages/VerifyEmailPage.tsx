import { ApolloError, gql, useMutation } from "@apollo/client";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Layout from "../components/layout/Layout";
import { useAuth } from "../lib/auth-context";
import { useDocumentTitle } from "../lib/useDocumentTitle";

const VERIFY_EMAIL = gql`
  mutation VerifyEmail($input: VerifyEmailInput!) {
    verifyEmail(input: $input)
  }
`;

export default function VerifyEmailPage() {
  useDocumentTitle("Verify Email");
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email...");
  const [verifyEmail] = useMutation(VERIFY_EMAIL);
  const { refetchUser } = useAuth();

  useEffect(() => {
    let isActive = true;

    async function verify() {
      if (token.length < 32) {
        setStatus("error");
        setMessage("This verification link is missing a valid token.");
        return;
      }

      try {
        await verifyEmail({ variables: { input: { token } } });
        if (!isActive) return;
        await refetchUser();
        setStatus("success");
        setMessage("Email verified. Your account is ready.");
      } catch (error) {
        if (!isActive) return;
        setStatus("error");
        setMessage(normalizeError(error));
      }
    }

    verify();
    return () => {
      isActive = false;
    };
  }, [refetchUser, token, verifyEmail]);

  return (
    <Layout>
      <div className="auth-shell">
        <div className="auth-centered">
          <div className="card auth-card" aria-label="Email verification">
            <div className="card-body">
              <div className="stack auth-stack">
                {status === "loading" && <Loader2 className="spin" size={28} aria-hidden="true" />}
                {status === "success" && <CheckCircle2 size={32} aria-hidden="true" />}
                {status === "error" && <AlertCircle size={32} aria-hidden="true" />}
                <h2 className="auth-heading">Verify email</h2>
                <p className={`hint auth-subtext ${status === "error" ? "error" : status === "success" ? "success" : ""}`} aria-live="polite">
                  {message}
                </p>
                <Link className="primary full-width text-center" to="/dashboard">
                  Continue
                </Link>
                <Link className="auth-help-link" to="/auth">
                  Back to account
                </Link>
              </div>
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
    return message || "Unable to verify email.";
  }
  if (error instanceof Error) return error.message;
  return "Unable to verify email.";
}
