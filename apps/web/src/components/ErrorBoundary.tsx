import { WarningCircleIcon as AlertCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { HouseIcon as Home } from "@phosphor-icons/react/dist/csr/House";
import { ArrowClockwiseIcon as RefreshCw } from "@phosphor-icons/react/dist/csr/ArrowClockwise";
import { Component, ErrorInfo, ReactNode } from "react";
import { reportClientError } from "../lib/error-reporting";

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
    reportClientError(error, {
      componentStack: info.componentStack,
      source: "react-error-boundary",
    });
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <main
          className="error-boundary-shell"
          role="alert"
          aria-labelledby="error-boundary-title"
        >
          <section className="error-boundary-card">
            <div className="error-boundary-icon" aria-hidden="true">
              <AlertCircle size={30} />
            </div>
            <h1 id="error-boundary-title" className="error-boundary-title">
              Something went wrong
            </h1>
            <p className="error-boundary-copy">
              An unexpected error occurred. You can try refreshing or click
              below to recover.
            </p>
            {import.meta.env.DEV && this.state.error && (
              <pre className="error-boundary-debug">
                {this.state.error.message}
                {"\n"}
                {this.state.error.stack}
              </pre>
            )}
            <div className="error-boundary-actions">
              <button
                type="button"
                onClick={this.handleRetry}
                className="ui-button ui-button-primary"
              >
                <RefreshCw size={16} />
                Try again
              </button>
              <a
                href="/"
                className="ui-button ui-button-secondary"
              >
                <Home size={16} />
                Go home
              </a>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
