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
import type { SupabaseClient } from "@supabase/supabase-js";
import { authProvider, mobileAuthMode } from "./config";
import { getSupabaseClient, supabaseSessionToStored } from "./supabase";
import {
  getOrCreateInstallationId,
  loadRegisteredDeviceId,
  secureSessionStore,
  setAccessToken,
  setRegisteredDeviceId,
  type SessionStore,
  type StoredSession,
} from "./session";

/**
 * Client-side identity state (Milestone 1).
 *
 * The backend remains the sole authentication/authorization boundary; this
 * context mirrors who the device is signed in as so the shell can render
 * honestly. The session persists in SecureStore across restarts. In dev
 * mode the identity is the chosen dev partner; in provider mode Supabase
 * Auth owns the session (SecureStore-backed, auto-refreshed) and this
 * provider mirrors it into the session seam on every auth-state change.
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
  /**
   * Injectable Supabase client for tests. `undefined` uses the env-driven
   * shared client (null when unconfigured); `null` disables Supabase.
   */
  supabaseClient?: Pick<SupabaseClient, "auth"> | null;
}

async function defaultRegisterCurrentDevice(userId: string): Promise<void> {
  const { registerDevice } = await import("./api");
  const installationId = await getOrCreateInstallationId();
  const device = await registerDevice(
    {
      installationId,
      name: Platform.OS === "android" ? "Android phone" : "Phone",
      platform: Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "unknown",
    },
    userId,
  );
  // Milestone 2: remember the server device id so realtime sockets bind
  // to this device (revocation then disconnects exactly this phone).
  await setRegisteredDeviceId(device.id);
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

  const supabaseRef = useRef<Pick<SupabaseClient, "auth"> | null>(
    props.supabaseClient !== undefined ? props.supabaseClient : getSupabaseClient(),
  );

  useEffect(() => {
    // Restore the registered device id for realtime handshake binding.
    void loadRegisteredDeviceId().catch(() => undefined);
    let cancelled = false;
    const supabase = supabaseRef.current;
    if (supabase !== null) {
      // Supabase owns the session: restore it, then mirror every change
      // (sign-in, token refresh, sign-out) into the session seam.
      const applySupabaseSession = (stored: StoredSession | null) => {
        applySession(stored);
        if (stored !== null) {
          void storeRef.current.save(stored).catch(() => undefined);
          void registerRef.current(stored.userId).catch(() => undefined);
        } else {
          void storeRef.current.clear().catch(() => undefined);
        }
      };
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!cancelled) {
          applySupabaseSession(supabaseSessionToStored(session));
        }
      });
      void supabase.auth
        .getSession()
        .then(({ data }) => {
          if (!cancelled && !interactedRef.current) {
            applySupabaseSession(supabaseSessionToStored(data.session));
          }
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) {
            setRestoring(false);
          }
        });
      return () => {
        cancelled = true;
        subscription.unsubscribe();
      };
    }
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
    void setRegisteredDeviceId(null).catch(() => undefined);
    // Revoke the Supabase session too; local state is already cleared, so a
    // network failure here must not resurrect the signed-in UI.
    void supabaseRef.current?.auth.signOut().catch(() => undefined);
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
