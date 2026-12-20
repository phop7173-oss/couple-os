import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Platform } from "react-native";
import { authProvider, mobileAuthMode } from "./config";
import {
  getOrCreateInstallationId,
  secureSessionStore,
  setAccessToken,
  type SessionStore,
  type StoredSession,
} from "./session";

/**
 * Client-side identity state (Milestone 1).
 *
 * The backend remains the sole authentication/authorization boundary; this
 * context mirrors who the device is signed in as so the shell can render
 * honestly. The session persists in SecureStore across restarts. In dev
 * mode the identity is the chosen dev partner; in provider mode the
 * managed-auth SDK adapter (Clerk-first, pending Himura's account/keys)
 * will call `signInWithSession` with the provider user id + access token
 * and keep the token refreshed via `setAccessToken`.
 */
export interface IdentityState {
  userId: string | null;
  provider: string | null;
  /** True while a stored session is being restored at launch. */
  restoring: boolean;
  /** Dev-mode sign-in with a development identity. */
  signIn: (userId: string) => void;
  /** Provider-mode sign-in with a verified provider session. */
  signInWithSession: (session: StoredSession) => void;
  signOut: () => void;
}

const IdentityContext = createContext<IdentityState | null>(null);

export interface IdentityProviderProps {
  children: ReactNode;
  /** Injectable for tests; defaults to SecureStore. */
  sessionStore?: SessionStore;
  /** Injectable device registration for tests; defaults to the real API. */
  registerCurrentDevice?: (userId: string) => Promise<void>;
  /**
   * Register this device with the server on sign-in/restore. Enabled by
   * the root layout; off by default so unit tests stay network-free.
   */
  registerDeviceOnSignIn?: boolean;
}

async function defaultRegisterCurrentDevice(userId: string): Promise<void> {
  const { registerDevice } = await import("./api");
  const installationId = await getOrCreateInstallationId();
  await registerDevice(
    {
      installationId,
      name: Platform.OS === "android" ? "Android phone" : "Phone",
      platform: Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "unknown",
    },
    userId,
  );
}

export function IdentityProvider(props: IdentityProviderProps): React.JSX.Element {
  const storeRef = useRef<SessionStore>(props.sessionStore ?? secureSessionStore);
  const registerRef = useRef(
    props.registerDeviceOnSignIn === true
      ? (props.registerCurrentDevice ?? defaultRegisterCurrentDevice)
      : async () => undefined,
  );
  const [userId, setUserId] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  // A sign-in/out during restore wins over the stored session.
  const interactedRef = useRef(false);

  const applySession = useCallback((session: StoredSession | null) => {
    setUserId(session?.userId ?? null);
    setProvider(session?.provider ?? null);
    setAccessToken(session?.accessToken ?? null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const session = await storeRef.current.load().catch(() => null);
      if (cancelled || interactedRef.current) {
        setRestoring(false);
        return;
      }
      // A stored dev identity is only honored in dev mode; a provider
      // build never resurrects dev impersonation from storage.
      if (session !== null && session.provider === "dev" && mobileAuthMode !== "dev") {
        await storeRef.current.clear().catch(() => undefined);
        applySession(null);
      } else {
        applySession(session);
        if (session !== null) {
          void registerRef.current(session.userId).catch(() => undefined);
        }
      }
      setRestoring(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const signInWithSession = useCallback(
    (session: StoredSession) => {
      interactedRef.current = true;
      applySession(session);
      void storeRef.current.save(session).catch(() => undefined);
      void registerRef.current(session.userId).catch(() => undefined);
    },
    [applySession],
  );

  const signIn = useCallback(
    (id: string) => {
      const trimmed = id.trim();
      if (trimmed === "") {
        applySession(null);
        return;
      }
      signInWithSession({
        userId: trimmed,
        provider: mobileAuthMode === "provider" ? (authProvider ?? "provider") : "dev",
        accessToken: null,
        expiresAt: null,
      });
    },
    [applySession, signInWithSession],
  );

  const signOut = useCallback(() => {
    interactedRef.current = true;
    applySession(null);
    void storeRef.current.clear().catch(() => undefined);
  }, [applySession]);

  const value = useMemo(
    () => ({ userId, provider, restoring, signIn, signInWithSession, signOut }),
    [userId, provider, restoring, signIn, signInWithSession, signOut],
  );

  return <IdentityContext.Provider value={value}>{props.children}</IdentityContext.Provider>;
}

export function useIdentity(): IdentityState {
  const context = useContext(IdentityContext);
  if (context === null) {
    throw new Error("useIdentity must be used within an IdentityProvider");
  }
  return context;
}
