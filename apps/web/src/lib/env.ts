type Env = {
  apiUrl: string;
  enableGraphqlWs: boolean;
  warnings: string[];
};

type RawEnv = {
  PROD?: boolean;
  VITE_API_URL?: string;
  VITE_ENABLE_GRAPHQL_WS?: string;
};

export const localApiUrl = "http://localhost:4000/graphql";
export const sameOriginApiUrl = "/graphql";

function isLocalhostUrl(value: string) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(?::|\/|$)/i.test(value);
}

export function resolveWebEnv(raw: RawEnv): Env {
  const explicitApiUrl = raw.VITE_API_URL?.trim();
  const apiUrl = explicitApiUrl || (raw.PROD ? sameOriginApiUrl : localApiUrl);
  const warnings: string[] = [];

  if (raw.PROD && isLocalhostUrl(apiUrl)) {
    warnings.push("VITE_API_URL points to localhost in production. Set it to the deployed API URL before release.");
  }

  return {
    apiUrl,
    enableGraphqlWs: raw.VITE_ENABLE_GRAPHQL_WS === "true",
    warnings,
  };
}

export const env = resolveWebEnv(import.meta.env);

for (const warning of env.warnings) {
  console.warn(`[Tablio config] ${warning}`);
}
