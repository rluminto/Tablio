import { gql, useQuery } from "@apollo/client";

export const APP_CAPABILITIES = gql`
  query AppCapabilities {
    appCapabilities { accountEmailEnabled stagingMode demoEnabled }
  }
`;

interface AppCapabilities {
  accountEmailEnabled: boolean;
  stagingMode: boolean;
  demoEnabled: boolean;
}

export function useAppCapabilities(skip = false) {
  const { data, loading } = useQuery<{ appCapabilities: AppCapabilities }>(APP_CAPABILITIES, { skip });
  return { capabilities: data?.appCapabilities, loading };
}
