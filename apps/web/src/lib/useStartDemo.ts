import { gql, useMutation } from "@apollo/client";
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./auth-context";

export const START_DEMO = gql`
  mutation StartDemo {
    startDemo { token }
  }
`;

export function useStartDemo() {
  const [startDemo] = useMutation<{ startDemo: { token: string } }>(START_DEMO);
  const { login } = useAuth();
  const navigate = useNavigate();
  const inFlight = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openDemo() {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const { data } = await startDemo();
      const token = data?.startDemo.token;
      if (!token) throw new Error("Missing demo token");
      login(token);
      navigate("/dashboard", { replace: true });
    } catch {
      setError("The demo workspace couldn’t open. Try the demo again in a moment.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  return { openDemo, loading, error };
}
