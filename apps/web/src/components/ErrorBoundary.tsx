import { AlertCircle, RefreshCw } from "lucide-react";
import { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Optional fallback UI. If omitted, a default error card is rendered. */
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Catches unhandled React rendering errors and displays a recovery UI
 * instead of a blank screen. Wrap this around <App /> in main.tsx.
 */
export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // In production you'd send this to Sentry / LogRocket / etc.
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#14120f",
            color: "#ede8e3",
            fontFamily: '"Space Grotesk", sans-serif',
            padding: "2rem",
          }}
        >
          <div
            style={{
              maxWidth: 480,
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "1rem",
            }}
          >
            <AlertCircle size={48} color="#d98c8c" />
            <h1 style={{ fontSize: "1.5rem", margin: 0 }}>
              Something went wrong
            </h1>
            <p style={{ color: "#9a938b", margin: 0 }}>
              An unexpected error occurred. You can try refreshing or click
              below to recover.
            </p>
            {import.meta.env.DEV && this.state.error && (
              <pre
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 8,
                  padding: "1rem",
                  fontSize: "0.75rem",
                  textAlign: "left",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  maxHeight: 200,
                  overflow: "auto",
                  width: "100%",
                }}
              >
                {this.state.error.message}
                {"\n"}
                {this.state.error.stack}
              </pre>
            )}
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <button
                type="button"
                onClick={this.handleRetry}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  padding: "0.625rem 1.25rem",
                  background: "#d4a574",
                  color: "#14120f",
                  border: "none",
                  borderRadius: 8,
                  fontWeight: 600,
                  fontSize: "0.875rem",
                  cursor: "pointer",
                }}
              >
                <RefreshCw size={16} />
                Try again
              </button>
              <button
                type="button"
                onClick={() => (window.location.href = "/")}
                style={{
                  padding: "0.625rem 1.25rem",
                  background: "rgba(255,255,255,0.06)",
                  color: "#e7edf3",
                  border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 8,
                  fontWeight: 500,
                  fontSize: "0.875rem",
                  cursor: "pointer",
                }}
              >
                Go home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
