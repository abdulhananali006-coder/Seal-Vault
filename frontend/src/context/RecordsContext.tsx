import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { getRecords } from "@/services/api";
import type { SealRecord } from "@/types";

interface RecordsState {
  records: SealRecord[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<SealRecord[]>;
  upsertRecord: (record: SealRecord) => void;
  getRecord: (recordUid: string) => SealRecord | undefined;
}

const RecordsContext = createContext<RecordsState | undefined>(undefined);

/** Shared live records state backed by GET /api/v1/records. */
export function RecordsProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<SealRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getRecords();
      setRecords(data);
      return data;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not reach the SealVault backend.",
      );
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const upsertRecord = useCallback((record: SealRecord) => {
    setRecords((prev) => {
      const idx = prev.findIndex((r) => r.record_uid === record.record_uid);
      if (idx === -1) return [record, ...prev];
      const next = [...prev];
      next[idx] = record;
      return next;
    });
  }, []);

  const getRecord = useCallback(
    (recordUid: string) => records.find((r) => r.record_uid === recordUid),
    [records],
  );

  return (
    <RecordsContext.Provider
      value={{ records, loading, error, refresh, upsertRecord, getRecord }}
    >
      {children}
    </RecordsContext.Provider>
  );
}

export function useRecords(): RecordsState {
  const ctx = useContext(RecordsContext);
  if (!ctx) {
    throw new Error("useRecords must be used inside <RecordsProvider>.");
  }
  return ctx;
}
