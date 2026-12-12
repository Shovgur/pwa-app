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
import {
  fetchPublicVenue,
  fetchPublicVenues,
  type PublicVenue,
} from "../lib/publicVenues";
import {
  partnerVenueToCourt,
  partnerVenueToVenueCard,
} from "../utils/venueAdapters";
import type { VenueCardProps } from "../components/ui/VenueCard";
import type { Court } from "./BookingContext";
import { isDemoMode } from "../demo/demoMode";
import { subscribe as subscribeDemoStore } from "../demo/demoStore";

export const VENUES_CHANNEL = "bookingo:venues";
export const VENUES_REFETCH_THROTTLE_MS = 30_000;
/** Тихий опрос каталога (телефон/другой браузер без SSE) */
export const VENUES_POLL_MS = 15_000;

interface LoadOpts {
  silent?: boolean;
}

interface PublicVenuesCtx {
  venues: PublicVenue[];
  isLoading: boolean;
  error: string | null;
  catalogItems: (VenueCardProps & {
    type: "sport" | "loft" | "pool" | "meeting" | "poker";
    sportTypeId?: string | null;
    hasPromo?: boolean;
  })[];
  courts: Court[];
  getVenue: (id: string) => PublicVenue | undefined;
  refresh: (opts?: LoadOpts) => Promise<void>;
  /** Сигнал другим вкладкам / своему провайдеру после мутации партнёра */
  notifyVenuesChanged: () => void;
}

const PublicVenuesContext = createContext<PublicVenuesCtx | null>(null);

export function PublicVenuesProvider({ children }: { children: ReactNode }) {
  const [venues, setVenues] = useState<PublicVenue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastFetchAt = useRef(0);
  const inFlight = useRef(false);

  const load = useCallback(async (opts: LoadOpts = {}) => {
    const silent = Boolean(opts.silent);
    if (inFlight.current) return;
    inFlight.current = true;
    if (!silent) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const list = await fetchPublicVenues();
      setVenues(list);
      setError(null);
      lastFetchAt.current = Date.now();
    } catch (e) {
      if (!silent) {
        setVenues([]);
        setError(
          e instanceof Error ? e.message : "Не удалось загрузить площадки",
        );
      }
      // silent: оставляем текущий список
    } finally {
      inFlight.current = false;
      if (!silent) setIsLoading(false);
    }
  }, []);

  const notifyVenuesChanged = useCallback(() => {
    // Своя вкладка: silent load сразу. Другие вкладки — через BroadcastChannel.
    void load({ silent: true });
    try {
      const ch = new BroadcastChannel(VENUES_CHANNEL);
      ch.postMessage({ type: "venues-changed", at: Date.now() });
      ch.close();
    } catch {
      /* BroadcastChannel may be unavailable */
    }
  }, [load]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isDemoMode()) return;
    return subscribeDemoStore(() => {
      void load({ silent: true });
    });
  }, [load]);

  useEffect(() => {
    if (isDemoMode()) return;

    const tick = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void load({ silent: true });
    };

    const maybeRefetchOnVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastFetchAt.current < VENUES_REFETCH_THROTTLE_MS) return;
      void load({ silent: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") maybeRefetchOnVisible();
    };

    const id = window.setInterval(tick, VENUES_POLL_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load]);

  useEffect(() => {
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel(VENUES_CHANNEL);
      ch.onmessage = () => {
        // Не дублируем только что сделанный notify в этой же вкладке
        if (inFlight.current) return;
        if (Date.now() - lastFetchAt.current < 800) return;
        void load({ silent: true });
      };
    } catch {
      return undefined;
    }
    return () => {
      try {
        ch?.close();
      } catch {
        /* ignore */
      }
    };
  }, [load]);

  const catalogItems = useMemo(
    () => venues.map((v, i) => partnerVenueToVenueCard(v, i * 0.02)),
    [venues],
  );

  const courts = useMemo(() => venues.map(partnerVenueToCourt), [venues]);

  const getVenue = useCallback(
    (id: string) => venues.find((v) => v.id === id),
    [venues],
  );

  return (
    <PublicVenuesContext.Provider
      value={{
        venues,
        isLoading,
        error,
        catalogItems,
        courts,
        getVenue,
        refresh: load,
        notifyVenuesChanged,
      }}
    >
      {children}
    </PublicVenuesContext.Provider>
  );
}

export function usePublicVenues() {
  const ctx = useContext(PublicVenuesContext);
  if (!ctx)
    throw new Error("usePublicVenues must be used within PublicVenuesProvider");
  return ctx;
}

export async function loadPublicVenueById(
  id: string,
): Promise<PublicVenue | null> {
  return fetchPublicVenue(id);
}
