// spec/app/nav.md, "Story: Create from one composer"
import { ArrowUpRight, BookOpen } from "lucide-react";
import { useState } from "react";
import { Button } from "@repo/ui";
import { balanceOf } from "../../../../gen/app__billing__ledger.ts";
import type { ComposerMode } from "../../../../gen/app__nav.ts";
import { docAt, searchDocs } from "../../../docs.ts";
import { ModelSelector } from "../../ModelSelector.tsx";
import { useRemote } from "../../remote.ts";
import { useSession } from "../../session.ts";
import { ChatSection } from "../console/ChatSection.tsx";
import { TermsAcceptance, termsVersion } from "../console/terms-acceptance.tsx";
import { workspacePreferences } from "../console/workspace-preferences.vibe";
import { useChatImage } from "./chat-image.tsx";
import { useChatVideo } from "./ConsumerVideo.tsx";
import { MediaGallery } from "./MediaGallery.tsx";
import type { ChatComposer, MediaComposerTool } from "./composer-tool.ts";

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
      <section aria-label="Documentation search results" aria-live="polite" className="my-1.5 grid gap-1 rounded-lg border border-border bg-card p-2.5 text-sm">
        <h2 className="font-semibold">Documentation results</h2>
        <p className="wrap-anywhere text-muted-foreground">{query}</p>
        {results.length ? (
          <ul className="grid gap-0.5">
            {results.map(({ id, url }) => {
              const { title, description } = docAt(url.slice("/docs/".length) || "index");
              return (
                <li key={id}>
                  <a href={url} className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-md px-1.5 py-1 leading-tight hover:bg-accent md:min-h-9 pointer-coarse:min-h-11">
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

function ChatWorkspace({ mode, draft, wallet }: Pick<ChatComposer, "mode" | "draft"> & { wallet: string | undefined }) {
  const settings = useRemote("console");
  const crm = useRemote("admin-crm");
  const ledger = useRemote("billing-ledger");
  const { crmProfile, acceptTerms } = workspacePreferences({ wallet: wallet ?? "", settings, crm });
  const balance = wallet && ledger.state ? balanceOf(ledger.state, wallet) : undefined;
  const termsBlocked = wallet !== undefined && !(crmProfile?.termsVersion === termsVersion && crmProfile.termsAcceptedAt > 0);
  const image = useChatImage({ wallet, balance, termsBlocked });
  const { tool: videoTool, result: videoResult, attach: attachVideo, videoSelectors, latestVideo } = useChatVideo({ wallet, balance, termsBlocked });
  const docs = useDocsTool();
  const [searchDocsEnabled, setSearchDocsEnabled] = useState(false);
  const selected = mode === "Image" ? image.tool : mode === "Video" ? videoTool : searchDocsEnabled ? docs.tool : undefined;
  const modelSelector = mode === "Image" ? <ModelSelector label="Image model" {...image.modelPicker} />
    : mode === "Video" ? videoSelectors : undefined;
  const options = mode === "Text" ? (
    <Button type="button" variant={searchDocsEnabled ? "secondary" : "ghost"} size="sm" className="min-h-11 min-w-11 gap-1 px-1.5 text-sm md:min-h-9 md:min-w-9 pointer-coarse:min-h-11 pointer-coarse:min-w-11" aria-pressed={searchDocsEnabled} title="Search docs"
      onClick={() => setSearchDocsEnabled(!searchDocsEnabled)}>
      <BookOpen size={16} aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">Search docs</span>
    </Button>
  ) : null;
  return <ChatSection surface="consumer" notices={termsBlocked && crm.state !== undefined ? <TermsAcceptance onAccept={acceptTerms} /> : null}
    composer={{ mode, draft, selected, modelSelector, options, results: <>{image.result}{videoResult}{docs.result}</> }}
    workspaceLayout={(chat, conversations) => (
      <MediaGallery signedIn={wallet !== undefined} history={settings.state?.history}
        refreshKey={[image.latestImage, latestVideo].join(":")} conversations={conversations}>
        <div ref={attachVideo} className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-2 py-1 sm:px-4 sm:py-2">{chat}</div>
      </MediaGallery>
    )} />;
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
  return <ChatWorkspace key={wallet === undefined ? "guest" : login ?? wallet} mode={mode} draft={draft} wallet={wallet} />;
}
