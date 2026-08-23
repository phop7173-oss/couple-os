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
import type { CoupleView } from "@couple-os/shared";
import { fetchMyCouple } from "./api";
import { useIdentity } from "./identity";

/**
 * Couple-aware application state.
 *
 * This context mirrors the authenticated user's relationship to a couple so
 * the shell can render genuine couple information. It is NOT an
 * authorization boundary: the backend always remains the source of truth and
 * resolves the couple from the user's membership. This context only reflects
 * the couple the server authorizes for the current (development) identity.
 */
export type CoupleState =
  | { status: "unsigned" }
  | { status: "loading" }
  | { status: "present"; couple: CoupleView }
  | { status: "absent" }
  | { status: "error"; message: string };

export interface CoupleContextValue {
  state: CoupleState;
  /** Re-resolves the current user's couple from the server. */
  refresh: () => void;
}

const CoupleContext = createContext<CoupleContextValue | null>(null);

export function CoupleProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { userId } = useIdentity();
  const [state, setState] = useState<CoupleState>({ status: "unsigned" });
  const loadIdRef = useRef(0);

  const load = useCallback(async (user: string) => {
    const loadId = ++loadIdRef.current;
    setState({ status: "loading" });
    try {
      const couple = await fetchMyCouple(user);
      if (loadIdRef.current !== loadId) {
        return;
      }
      setState(couple === null ? { status: "absent" } : { status: "present", couple });
    } catch (error) {
      if (loadIdRef.current !== loadId) {
        return;
      }
      const message = error instanceof Error && error.message !== "" ? error.message : "Failed to load your couple space.";
      setState({ status: "error", message });
    }
  }, []);

  useEffect(() => {
    if (userId === null) {
      loadIdRef.current += 1;
      setState({ status: "unsigned" });
      return;
    }
    void load(userId);
  }, [userId, load]);

  const refresh = useCallback(() => {
    if (userId !== null) {
      void load(userId);
    }
  }, [userId, load]);

  const value = useMemo(() => ({ state, refresh }), [state, refresh]);

  return <CoupleContext.Provider value={value}>{children}</CoupleContext.Provider>;
}

export function useCouple(): CoupleContextValue {
  const context = useContext(CoupleContext);
  if (context === null) {
    throw new Error("useCouple must be used within a CoupleProvider");
  }
  return context;
}