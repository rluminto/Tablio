type Env = {
  apiUrl: string;
};

const fallbackApiUrl = "http://localhost:4000/graphql";

export const env: Env = {
  apiUrl: import.meta.env.VITE_API_URL ?? fallbackApiUrl,
};
