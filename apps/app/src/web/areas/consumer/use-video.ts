// spec/app/gateway/index.md, "Story: Generate a private video with credits"; spec/app/gateway/index.md, "A video quote and submission use the selected clip length"; spec/app/billing/ledger.md, "Story: Move credit"
import { useCallback, useRef, useState } from "react";
import { generationStartedAt } from "./generation-clock.vibe";
import type { MediaModelPicker } from "./composer-tool.ts";
import {
  confirmVideoAge,
  lastVideoRef,
  linkedVideoRef,
  newVideoRef,
  rememberVideoRef,
  startVideo,
  videoAge,
  videoCapability,
  videoQuote,
  VideoRequestError,
  watchVideo,
  type VideoAge,
  type VideoCapability,
  type VideoJobView,
  type VideoQuote,
} from "./video-client.vibe";

type Availability = "checking" | "available" | "unavailable";
type VideoOperation = "quote" | "start" | "age-confirm" | "age-check";

function pending(job: VideoJobView) {
  return job.stage === "pending";
}

export function useVideoWorkspace(wallet: string | undefined) {
  const [capability, setCapability] = useState<VideoCapability>();
  const [selectedModel, setSelectedModel] = useState<string>();
  const [selectedSeconds, setSelectedSeconds] = useState<number>();
  const models = capability?.models ?? [];
  const durations = capability?.durations ?? [];
  const model = models.find(({ id }) => id === selectedModel) ?? models[0];
  const seconds = selectedSeconds ?? durations[0];
  const availability: Availability = capability === undefined ? "checking"
    : capability.available && model && seconds !== undefined ? "available" : "unavailable";
  const [age, setAge] = useState<VideoAge | { status: "unavailable" }>();
  const [quote, setQuote] = useState<VideoQuote>();
  const [job, setJob] = useState<VideoJobView>();
  const [submittingSince, setSubmittingSince] = useState<number>();
  const [busy, setBusy] = useState<VideoOperation>();
  const [error, setError] = useState<string>();
  const lifetime = useRef<AbortController | undefined>(undefined);
  const operation = useRef<VideoOperation | undefined>(undefined);
  const unresolved = useRef<string | undefined>(undefined);
  const watcher = useRef<{ ref: string; signal: AbortSignal } | undefined>(undefined);

  const refreshAge = useCallback(async (signal: AbortSignal) => {
    let age: VideoAge | { status: "unavailable" };
    try {
      age = await videoAge(signal);
    } catch {
      age = { status: "unavailable" };
    }
    if (signal.aborted) return;
    setAge(age);
    if (age.status !== "confirmed") {
      setJob(undefined);
      setQuote(undefined);
    }
    return age.status;
  }, []);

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
      if (failure instanceof VideoRequestError && (failure.status === 401 || failure.status === 403)) {
        unresolved.current = ref;
        setAge(undefined);
        setJob(undefined);
        setQuote(undefined);
        if (await refreshAge(signal) !== "confirmed") return;
        unresolved.current = undefined;
      }
      setError("Could not check the video status. Reload this page to try again.");
    } finally {
      if (watcher.current === active) watcher.current = undefined;
    }
  }, [wallet, refreshAge]);

  const resume = useCallback((signal: AbortSignal) => {
    if (!wallet || signal.aborted) return;
    const linked = linkedVideoRef();
    const ref = unresolved.current ?? linked ?? lastVideoRef(wallet, "attempt") ?? lastVideoRef(wallet, "job");
    if (!ref) return;
    unresolved.current = ref;
    void watch(ref, signal, undefined, linked === ref);
  }, [wallet, watch]);

  const attach = useCallback((node: HTMLElement | null) => {
    if (node === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    lifetime.current = controller;
    setCapability(undefined);
    setSelectedModel(undefined);
    setSelectedSeconds(undefined);
    setAge(undefined);
    setQuote(undefined);
    setJob(undefined);
    setError(undefined);
    setBusy(undefined);
    operation.current = undefined;
    unresolved.current = undefined;
    watcher.current = undefined;
    if (wallet) void refreshAge(signal).then((status) => {
      if (status === "confirmed") resume(signal);
    });
    void videoCapability(signal).then((offered) => {
      if (!signal.aborted) setCapability(offered);
    }).catch(() => {
      if (!signal.aborted) setCapability({ available: false, models: [], durations: [] });
    });
    return () => controller.abort();
  }, [wallet, refreshAge, resume]);

  async function confirmAge(action: "confirm" | "check") {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || !wallet || age === undefined || age.status === "confirmed" || operation.current) return;
    const requested = action === "confirm" ? "age-confirm" : "age-check";
    operation.current = requested;
    setBusy(requested);
    setError(undefined);
    try {
      if (action === "check") {
        if (await refreshAge(signal) === "confirmed") resume(signal);
        return;
      }
      const status = await confirmVideoAge(signal);
      if (!signal.aborted) {
        setAge(status);
        resume(signal);
      }
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof VideoRequestError ? failure.message : "Could not confirm your age. Try again.");
    } finally {
      if (!signal.aborted) {
        operation.current = undefined;
        setBusy(undefined);
      }
    }
  }

  async function requestQuote() {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || !wallet || age?.status !== "confirmed" || availability !== "available" ||
      !model || seconds === undefined || operation.current || unresolved.current) return;
    operation.current = "quote";
    setBusy("quote");
    setError(undefined);
    try {
      const next = await videoQuote({ model: model.id, seconds }, signal);
      if (!signal.aborted) setQuote(next);
    } catch (failure) {
      if (!signal.aborted && failure instanceof VideoRequestError && (failure.status === 401 || failure.status === 403)) {
        setQuote(undefined);
        await refreshAge(signal);
      }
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
    if (!signal || signal.aborted || !wallet || age?.status !== "confirmed" || !quote || quote.model !== model?.id || quote.seconds !== seconds || text === "" ||
      operation.current || unresolved.current || (job && pending(job))) return false;
    operation.current = "start";
    setBusy("start");
    setSubmittingSince(generationStartedAt());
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
        if (failure.status === 409 || failure.status === 401 || failure.status === 403) setQuote(undefined);
        if (failure.status === 401 || failure.status === 403) await refreshAge(signal);
        if (!signal.aborted) setError(failure.message);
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

  const pickerDisabled = busy !== undefined || job?.stage === "pending";
  function clearQuote() {
    setQuote(undefined);
    setError(undefined);
  }

  const modelPicker: MediaModelPicker = {
    choices: models,
    selected: model?.id,
    disabled: pickerDisabled,
    emptyLabel: availability === "checking" ? "Checking video models…" : "No video models available",
    pick: (id) => {
      if (pickerDisabled || operation.current || id === model?.id || !models.some((choice) => choice.id === id)) return;
      setSelectedModel(id);
      clearQuote();
    },
  };
  const durationPicker = {
    choices: durations,
    selected: seconds,
    disabled: pickerDisabled,
    pick: (duration: number) => {
      if (pickerDisabled || operation.current || duration === seconds || !durations.includes(duration)) return;
      setSelectedSeconds(duration);
      clearQuote();
    },
  };
  return { attach, availability, modelPicker, durationPicker, age, confirmAge, quote, requestQuote, submit, job, busy, error, submittingSince };
}
