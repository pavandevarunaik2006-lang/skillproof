import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { api, tokenStore, type MeResponse, type TokenResponse } from "./api";

interface AuthValue {
  me: MeResponse | undefined;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: { email: string; password: string; name: string; usn?: string }) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: me, isLoading } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<MeResponse>("/me"),
    enabled: Boolean(tokenStore.get()),
    retry: false,
  });

  const accept = useCallback(
    async (response: TokenResponse) => {
      tokenStore.set(response.accessToken);
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.fetchQuery({ queryKey: ["me"], queryFn: () => api<MeResponse>("/me") });
    },
    [queryClient],
  );

  const value = useMemo<AuthValue>(
    () => ({
      me,
      loading: isLoading,
      signIn: async (email, password) =>
        accept(await api<TokenResponse>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) })),
      signUp: async (input) =>
        accept(await api<TokenResponse>("/auth/register", { method: "POST", body: JSON.stringify(input) })),
      signOut: () => {
        // Drop the token and every cached response, then leave the app: otherwise the
        // last profile stays on screen and sign-out appears to do nothing.
        tokenStore.clear();
        queryClient.setQueryData(["me"], undefined);
        queryClient.clear();
        navigate("/", { replace: true });
      },
    }),
    [me, isLoading, accept, queryClient, navigate],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
