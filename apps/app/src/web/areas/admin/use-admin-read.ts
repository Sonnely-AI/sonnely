// spec/app/admin/index.md, "What the admin reads elsewhere"
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useSession } from "../../session.ts";

type AdminRead<T> = { revision: number; data?: T; error?: string; readAt?: number };

function readStore<T>(load: () => Promise<T>) {
  let snapshot: AdminRead<T> | undefined;
  return {
    read: () => snapshot,
    subscribe(revision: number, notify: () => void) {
      let active = true;
      const publish = (next: AdminRead<T>) => {
        if (!active) return;
        snapshot = next;
        notify();
      };
      void load().then(
        (data) => publish({ revision, data, readAt: Date.now() }),
        (error: unknown) => publish({ revision, error: error instanceof Error ? error.message : "Admin read failed" }),
      );
      return () => {
        active = false;
      };
    },
  };
}

export function useAdminRead<Query extends string | number | undefined, Data>(
  load: ((query: Query) => Promise<Data>) | undefined,
  query: Query,
  revision = 0,
) {
  const { state: session } = useSession();
  const digest = session?.tag === "SignedIn" ? session.sessions?.find((login) => login.current)?.digest : undefined;
  const store = useMemo(() => digest && load ? readStore(() => load(query)) : undefined, [digest, load, query]);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(revision, notify) ?? (() => {}), [store, revision]);
  const read = useCallback(() => store?.read(), [store]);
  return useSyncExternalStore(subscribe, read, read);
}
