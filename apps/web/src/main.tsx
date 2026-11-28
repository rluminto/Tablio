import React from "react";
import ReactDOM from "react-dom/client";
import { ApolloProvider } from "@apollo/client";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { client } from "./lib/apollo";
import { installGlobalErrorReporting } from "./lib/error-reporting";
import "./app.css";
import "./styles.css";
import "./modern.css";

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
