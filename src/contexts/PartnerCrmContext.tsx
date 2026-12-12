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
import { usePartnerAuth } from "./PartnerAuthContext";
import {
  fetchPartnerBookings,
  PartnerApiError,
  updatePartnerBookingStatus,
  type BookingStatus,
  type PartnerBooking,
} from "../lib/partnerCrm";
import { isDemoMode } from "../demo/demoMode";
import { subscribe as subscribeDemoStore } from "../demo/demoStore";
import { can } from "../utils/partnerAccess";

export const CRM_POLL_MS = 20_000;

interface ReloadOpts {
  silent?: boolean;
}

interface PartnerCrmCtx {
  bookings: PartnerBooking[];
  isLoading: boolean;
  error: string;
  /** Брони, ждущие подтверждения — счётчик в навигации у управляющего */
  pendingCount: number;
  updatingId: string | null;
  reload: (opts?: ReloadOpts) => Promise<void>;
  changeStatus: (
    id: string,
    status: BookingStatus,
  ) => Promise<{ success: boolean; error?: string }>;
}

const PartnerCrmContext = createContext<PartnerCrmCtx | null>(null);

/** Брони грузим только для управляющего — владельцу CRM недоступен. */
export function PartnerCrmProvider({ children }: { children: ReactNode }) {
  const { partner } = usePartnerAuth();
  const crmEnabled = partner?.role ? can(partner.role, "crm") : false;

  const [bookings, setBookings] = useState<PartnerBooking[]>([]);
  const [isLoading, setIsLoading] = useState(crmEnabled);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const inFlight = useRef(false);
  const updatingIdRef = useRef<string | null>(null);
  const pollStoppedRef = useRef(false);
  const crmEnabledRef = useRef(crmEnabled);

  useEffect(() => {
    updatingIdRef.current = updatingId;
  }, [updatingId]);

  useEffect(() => {
    crmEnabledRef.current = crmEnabled;
    if (!crmEnabled) pollStoppedRef.current = false;
  }, [crmEnabled]);

  const reload = useCallback(async (opts: ReloadOpts = {}) => {
    const silent = Boolean(opts.silent);
    if (!crmEnabledRef.current) {
      setBookings([]);
      setIsLoading(false);
      setError("");
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    if (!silent) {
      setIsLoading(true);
      setError("");
    }
    try {
      setBookings(await fetchPartnerBookings());
      pollStoppedRef.current = false;
      if (silent) setError("");
    } catch (e) {
      if (e instanceof PartnerApiError && e.status === 401) {
        pollStoppedRef.current = true;
      }
      if (!silent) {
        setError(e instanceof Error ? e.message : "Не удалось загрузить брони");
        // Не обнуляем bookings при silent-ошибке; при явной тоже оставляем
        // список, чтобы UI не мигал пустотой.
      }
    } finally {
      inFlight.current = false;
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, crmEnabled]);

  useEffect(() => {
    if (!isDemoMode() || !crmEnabled) return;
    return subscribeDemoStore(() => {
      void reload({ silent: true });
    });
  }, [crmEnabled, reload]);

  // Poll + visibility/focus refetch
  useEffect(() => {
    if (!crmEnabled || isDemoMode()) return;
    pollStoppedRef.current = false;

    const tick = () => {
      if (pollStoppedRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (updatingIdRef.current != null) return;
      void reload({ silent: true });
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    const onFocus = () => tick();

    const id = window.setInterval(tick, CRM_POLL_MS);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, [crmEnabled, reload]);

  const changeStatus = useCallback(
    async (id: string, status: BookingStatus) => {
      setUpdatingId(id);
      try {
        const updated = await updatePartnerBookingStatus(id, status);
        setBookings((prev) => prev.map((b) => (b.id === id ? updated : b)));
        return { success: true };
      } catch (e) {
        return {
          success: false,
          error: e instanceof Error ? e.message : "Не удалось изменить статус",
        };
      } finally {
        setUpdatingId(null);
      }
    },
    [],
  );

  const pendingCount = useMemo(
    () =>
      crmEnabled ? bookings.filter((b) => b.status === "pending").length : 0,
    [bookings, crmEnabled],
  );

  const value = useMemo<PartnerCrmCtx>(
    () => ({
      bookings,
      isLoading,
      error,
      pendingCount,
      updatingId,
      reload,
      changeStatus,
    }),
    [
      bookings,
      isLoading,
      error,
      pendingCount,
      updatingId,
      reload,
      changeStatus,
    ],
  );

  return (
    <PartnerCrmContext.Provider value={value}>
      {children}
    </PartnerCrmContext.Provider>
  );
}

export function usePartnerCrm() {
  const ctx = useContext(PartnerCrmContext);
  if (!ctx)
    throw new Error("usePartnerCrm must be used within <PartnerCrmProvider>");
  return ctx;
}
