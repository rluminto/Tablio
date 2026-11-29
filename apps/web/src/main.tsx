import React from "react";
import ReactDOM from "react-dom/client";
import { ApolloProvider } from "@apollo/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { client } from "./lib/apollo";
import { installGlobalErrorReporting } from "./lib/error-reporting";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./styles/tokens.css";
import "./app.css";
import "./styles.css";
import "./workspace.css";

installGlobalErrorReporting();

const root = document.getElementById("root");
if (!root) {
  throw new Error("Root container missing");
}

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ApolloProvider client={client}>
        <App />
      </ApolloProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
