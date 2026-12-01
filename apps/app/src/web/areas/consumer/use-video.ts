// spec/app/gateway/index.md, "Story: Generate a private video with credits"; spec/app/billing/ledger.md, "Story: Move credit"
import { useCallback, useRef, useState } from "react";
import type { MediaModelPicker } from "./composer-tool.ts";
import {
  lastVideoRef,
  linkedVideoRef,
  newVideoRef,
  rememberVideoRef,
  startVideo,
  videoCapability,
  videoQuote,
  VideoRequestError,
  watchVideo,
  type VideoJobView,
  type VideoModel,
  type VideoQuote,
} from "./video-client.vibe";

type Availability = "checking" | "available" | "unavailable";

function pending(job: VideoJobView) {
  return job.stage === "pending";
}

export function useVideoWorkspace(wallet: string | undefined) {
  const [models, setModels] = useState<VideoModel[]>();
  const [selected, setSelected] = useState<string>();
  const model = models?.find(({ id }) => id === selected) ?? models?.[0];
  const availability: Availability = models === undefined ? "checking" : model ? "available" : "unavailable";
  const [quote, setQuote] = useState<VideoQuote>();
  const [job, setJob] = useState<VideoJobView>();
  const [busy, setBusy] = useState<"quote" | "start">();
  const [error, setError] = useState<string>();
  const lifetime = useRef<AbortController | undefined>(undefined);
  const operation = useRef<"quote" | "start" | undefined>(undefined);
  const unresolved = useRef<string | undefined>(undefined);
  const watcher = useRef<{ ref: string; signal: AbortSignal } | undefined>(undefined);

  const watch = useCallback(async (ref: string, signal: AbortSignal, initial?: VideoJobView, linked = false) => {
    if (watcher.current?.ref === ref && watcher.current.signal === signal) return;
    const active = { ref, signal };
    watcher.current = active;
    try {
      await watchVideo(ref, signal, (snapshot) => {
        if (unresolved.current === ref) {
          unresolved.current = undefined;
          setError(undefined);
        }
        if (wallet) {
          rememberVideoRef(wallet, "job", snapshot.ref);
          if (lastVideoRef(wallet, "attempt") === snapshot.ref) rememberVideoRef(wallet, "attempt", "");
        }
        setJob(snapshot);
      }, initial);
    } catch (failure) {
      if (signal.aborted) return;
      if (failure instanceof VideoRequestError && failure.status === 404) {
        const previous = wallet && lastVideoRef(wallet, "job");
        if (unresolved.current === ref) unresolved.current = undefined;
        setJob((current) => current?.ref === ref ? undefined : current);
        if (wallet && previous === ref) rememberVideoRef(wallet, "job", "");
        setError(linked ? "This video is unavailable for this wallet." : "No video job is visible yet. You can retry this request.");
        if (!linked && previous && previous !== ref && !signal.aborted) void watch(previous, signal);
        return;
      }
      setError("Could not check the video status. Reload this page to try again.");
    } finally {
      if (watcher.current === active) watcher.current = undefined;
    }
  }, [wallet]);

  const attach = useCallback((node: HTMLElement | null) => {
    if (node === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    lifetime.current = controller;
    setModels(undefined);
    setSelected(undefined);
    setQuote(undefined);
    setJob(undefined);
    setError(undefined);
    setBusy(undefined);
    operation.current = undefined;
    unresolved.current = undefined;
    watcher.current = undefined;
    const linked = wallet ? linkedVideoRef() : undefined;
    const ref = wallet && (linked ?? lastVideoRef(wallet, "attempt") ?? lastVideoRef(wallet, "job"));
    if (ref) {
      unresolved.current = ref;
      void watch(ref, signal, undefined, linked !== undefined);
    }
    void videoCapability(signal).then(({ available, models: offered }) => {
      if (!signal.aborted) setModels(available ? offered : []);
    }).catch(() => {
      if (!signal.aborted) setModels([]);
    });
    return () => controller.abort();
  }, [wallet, watch]);

  async function requestQuote() {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || !wallet || !model || operation.current || unresolved.current) return;
    operation.current = "quote";
    setBusy("quote");
    setError(undefined);
    try {
      const next = await videoQuote(model.id, signal);
      if (!signal.aborted) setQuote(next);
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof VideoRequestError ? failure.message : "Could not check the video price.");
    } finally {
      if (!signal.aborted) {
        operation.current = undefined;
        setBusy(undefined);
      }
    }
  }

  async function submit(prompt: string) {
    const signal = lifetime.current?.signal;
    const text = prompt.trim();
    if (!signal || signal.aborted || !wallet || !quote || quote.model !== model?.id || text === "" ||
      operation.current || unresolved.current || (job && pending(job))) return false;
    operation.current = "start";
    setBusy("start");
    setError(undefined);
    const ref = lastVideoRef(wallet, "attempt") ?? newVideoRef();
    rememberVideoRef(wallet, "attempt", ref);
    try {
      const started = await startVideo({ ref, prompt: text, quote, wallet, signal });
      if (signal.aborted) return false;
      setQuote(undefined);
      rememberVideoRef(wallet, "job", ref);
      rememberVideoRef(wallet, "attempt", "");
      setJob(started);
      if (pending(started)) void watch(ref, signal, started);
      return true;
    } catch (failure) {
      if (signal.aborted) return false;
      if (failure instanceof VideoRequestError && [400, 401, 402, 403, 409, 429].includes(failure.status)) {
        if (failure.status === 409) setQuote(undefined);
        setError(failure.message);
      } else {
        unresolved.current = ref;
        setError("Checking whether generation started.");
        void watch(ref, signal);
      }
      return false;
    } finally {
      if (!signal.aborted) {
        operation.current = undefined;
        setBusy(undefined);
      }
    }
  }

  const modelPicker: MediaModelPicker = {
    choices: models ?? [],
    selected: model?.id,
    disabled: busy !== undefined || job?.stage === "pending",
    emptyLabel: availability === "checking" ? "Checking video models…" : "No video models available",
    pick: (id) => {
      if (operation.current || id === model?.id || !models?.some((choice) => choice.id === id)) return;
      setSelected(id);
      setQuote(undefined);
      setError(undefined);
    },
  };
  return { attach, availability, modelPicker, quote, requestQuote, submit, job, busy, error };
}
