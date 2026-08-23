import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * Client-side representation of the signed-in development identity.
 *
 * This is NOT an authentication system. The backend remains the sole
 * authentication and authorization boundary. This context only mirrors the
 * identity the user is operating under in the development harness so the
 * shell can display genuine signed-in information (and an honest "not signed
 * in" state before any identity has been entered). A future production app
 * will populate this from the managed-auth provider token instead.
 */
export interface IdentityState {
  /** The current development identity, or null when none has been entered. */
  userId: string | null;
  /** Records the dev identity the user is operating under. */
  signIn: (userId: string) => void;
  /** Clears the recorded identity. */
  signOut: () => void;
}

const IdentityContext = createContext<IdentityState | null>(null);

export function IdentityProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [userId, setUserId] = useState<string | null>(null);

  const signIn = useCallback((id: string) => {
    setUserId(id.trim() === "" ? null : id.trim());
  }, []);

  const signOut = useCallback(() => {
    setUserId(null);
  }, []);

  const value = useMemo(() => ({ userId, signIn, signOut }), [userId, signIn, signOut]);

  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>;
}

export function useIdentity(): IdentityState {
  const context = useContext(IdentityContext);
  if (context === null) {
    throw new Error("useIdentity must be used within an IdentityProvider");
  }
  return context;
}