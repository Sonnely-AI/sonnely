// spec/app/nav.md, "Story: Create from one composer"
import { ArrowUpRight, BookOpen } from "lucide-react";
import { useState } from "react";
import { Button, Select } from "@repo/ui";
import { balanceOf } from "../../../../gen/app__billing__ledger.ts";
import type { ComposerMode } from "../../../../gen/app__nav.ts";
import { docAt, searchDocs } from "../../../docs.ts";
import { useRemote } from "../../remote.ts";
import { useSession } from "../../session.ts";
import { ChatSection } from "../console/chat.tsx";
import { TermsAcceptance, termsVersion } from "../console/terms-acceptance.tsx";
import { workspacePreferences } from "../console/workspace-preferences.vibe";
import { useChatImage } from "./chat-image.tsx";
import { useChatVideo } from "./ConsumerVideo.tsx";
import type { ChatComposer, MediaComposerTool, MediaModelPicker } from "./composer-tool.ts";

function useDocsTool() {
  const [query, setQuery] = useState("");
  const exactPath = "/docs/" + query.toLowerCase();
  const results = searchDocs(query).results
    .toSorted((left, right) => Number(right.url === exactPath) - Number(left.url === exactPath))
    .slice(0, 3);
  const tool: MediaComposerTool = {
    actionLabel: "Search docs",
    maxLength: 200,
    canSubmit: (prompt) => Boolean(prompt.trim()) && prompt.trim().length <= 200,
    submit: (prompt) => {
      setQuery(prompt.trim());
      return Promise.resolve(true);
    },
    controls: null,
  };
  return {
    tool,
    result: query && (
      <section aria-label="Documentation search results" aria-live="polite" className="my-3 grid gap-2 rounded-lg border border-border bg-card p-4 text-sm">
        <h2 className="font-semibold">Documentation results</h2>
        <p className="wrap-anywhere text-muted-foreground">{query}</p>
        {results.length ? (
          <ul className="grid gap-1">
            {results.map(({ id, url }) => {
              const { title, description } = docAt(url.slice("/docs/".length) || "index");
              return (
                <li key={id}>
                  <a href={url} className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-md px-2 py-1 hover:bg-accent">
                    <strong className="wrap-anywhere">{title}</strong>
                    <ArrowUpRight size={14} className="text-muted-foreground" aria-hidden="true" />
                    <span className="line-clamp-1 text-muted-foreground">{description}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : <p>Try a specific term, such as billing or API keys.</p>}
      </section>
    ),
  };
}

function ModelSelector({ label, picker }: { label: string; picker: MediaModelPicker }) {
  return (
    <Select
      aria-label={label}
      className="w-auto min-w-0 max-w-full min-h-11 text-sm"
      value={picker.selected ?? ""}
      disabled={picker.disabled || picker.choices.length === 0}
      onChange={(event) => picker.pick(event.currentTarget.value)}
    >
      {picker.choices.length === 0 && <option value="">{picker.emptyLabel}</option>}
      {picker.choices.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
    </Select>
  );
}

function ChatWorkspace({ mode, draft, wallet }: Pick<ChatComposer, "mode" | "draft"> & { wallet: string | undefined }) {
  const settings = useRemote("console");
  const crm = useRemote("admin-crm");
  const ledger = useRemote("billing-ledger");
  const { crmProfile, acceptTerms } = workspacePreferences({ wallet: wallet ?? "", settings, crm });
  const balance = wallet && ledger.state ? balanceOf(ledger.state, wallet) : undefined;
  const termsBlocked = wallet !== undefined && !(crmProfile?.termsVersion === termsVersion && crmProfile.termsAcceptedAt > 0);
  const image = useChatImage({ wallet, balance, termsBlocked });
  const { tool: videoTool, result: videoResult, attach: attachVideo, modelPicker: videoModels } = useChatVideo({ wallet, balance, termsBlocked });
  const docs = useDocsTool();
  const [searchDocsEnabled, setSearchDocsEnabled] = useState(false);
  const selected = mode === "Image" ? image.tool : mode === "Video" ? videoTool : searchDocsEnabled ? docs.tool : undefined;
  const modelSelector = mode === "Image" ? <ModelSelector label="Image model" picker={image.modelPicker} />
    : mode === "Video" ? <ModelSelector label="Video model" picker={videoModels} /> : undefined;
  const options = mode === "Text" ? (
    <Button type="button" variant={searchDocsEnabled ? "secondary" : "ghost"} size="sm" className="min-h-11 min-w-11 gap-1.5 px-2 text-sm" aria-pressed={searchDocsEnabled} title="Search docs"
      onClick={() => setSearchDocsEnabled(!searchDocsEnabled)}>
      <BookOpen size={16} aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">Search docs</span>
    </Button>
  ) : null;
  return (
    <div ref={attachVideo} className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-3 py-2 sm:px-6 sm:py-3">
      <ChatSection surface="consumer" notices={termsBlocked && crm.state !== undefined ? <TermsAcceptance onAccept={acceptTerms} /> : null}
        composer={{ mode, draft, selected, modelSelector, options, results: <>{image.result}{videoResult}{docs.result}</> }} />
    </div>
  );
}

export function UnifiedChat({ mode }: { mode: ComposerMode }) {
  const { state, privateChat } = useSession();
  const wallet = state?.tag === "SignedIn" ? state.wallet : undefined;
  const login = privateChat?.key;
  const [saved, setSaved] = useState<{ login: string | undefined; text: string }>();
  const draft = {
    text: saved && (saved.login === undefined || saved.login === login) ? saved.text : "",
    write: (text: string) => setSaved({ login, text }),
  };
  return <ChatWorkspace key={wallet ?? "guest"} mode={mode} draft={draft} wallet={wallet} />;
}
