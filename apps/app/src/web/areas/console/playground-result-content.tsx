import { Download } from "lucide-react";
import { z } from "zod";
import { cn, Button } from "@repo/ui";
import { HighlightedCode, MarkdownContent } from "../../syntax.tsx";
import type { Workload } from "./playground-inference.tsx";

const playgroundArtifactClass = cn("grid gap-3 justify-items-start m-0", ([
  "[[data-console-playground]_&_figcaption]:text-muted-foreground [[data-console-playground]_&_figcaption]:text-[.8125rem]",
  "[[data-console-playground]_&_img]:[inline-size:auto] [[data-console-playground]_&_img]:[max-block-size:min(28rem,_58vh)] [[data-console-playground]_&_img]:object-contain",
  "[[data-console-playground]_&_figcaption]:flex [[data-console-playground]_&_figcaption]:items-center [[data-console-playground]_&_figcaption]:flex-wrap [[data-console-playground]_&_figcaption]:[gap:.75rem]",
].join(" ")));

const playgroundMarkdownClass = ([
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])]:text-[1rem] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])]:leading-[1.65] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_:is(pre,_table)]:[max-inline-size:100%] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_:is(pre,_table)]:overflow-auto",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block']]:max-w-full [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block']]:border-border [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block']]:bg-card",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-header']]:[border-bottom:1px_solid_var(--border)] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-header']]:[padding-inline:10px] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-header']]:text-muted-foreground",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']]:border-border [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']]:bg-background [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']]:[scrollbar-width:thin]",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']_pre]:bg-transparent",
].join(" "));

const playgroundResultListClass = cn("grid gap-2 m-0 ps-0", ([
  "[[data-console-playground]_&_:is(li,_div)]:flex [[data-console-playground]_&_:is(li,_div)]:items-baseline [[data-console-playground]_&_:is(li,_div)]:justify-between [[data-console-playground]_&_:is(li,_div)]:[gap:.75rem] [[data-console-playground]_&_:is(li,_div)]:[padding:.625rem_.75rem] [[data-console-playground]_&_:is(li,_div)]:border [[data-console-playground]_&_:is(li,_div)]:border-border [[data-console-playground]_&_:is(li,_div)]:rounded-control [[data-console-playground]_&_:is(li,_div)]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_ol&]:[counter-reset:rank]",
  "[[data-console-playground]_ol&_li::before]:[counter-increment:rank] [[data-console-playground]_ol&_li::before]:[content:counter(rank)] [[data-console-playground]_ol&_li::before]:text-muted-foreground",
  "[[data-console-playground]_&_li_>_span]:[flex:1]",
  "[[data-console-playground]_&_:is(strong,_dd)]:[font-variant-numeric:tabular-nums] [[data-console-playground]_&_:is(strong,_dd)]:whitespace-nowrap",
].join(" ")));

const ranked = z.array(z.object({ index: z.number().int(), relevance_score: z.number() }));
const vectors = z.array(z.object({ index: z.number().int(), embedding: z.array(z.number()) }));
const decision = z.record(z.string(), z.object({ noul: z.number() }));

export function PlaygroundResultContent({
  endpoint,
  text,
  imageUrl,
  audioUrl,
  data,
  documents,
}: {
  endpoint: Workload;
  text?: string;
  imageUrl?: string;
  audioUrl?: string;
  data?: unknown;
  documents?: string[];
}) {
  if (imageUrl)
    return (
      <figure data-playground-artifact className={playgroundArtifactClass}>
        <img src={imageUrl} alt="Generated output" />
        <figcaption>
          <span>PNG preview</span>
          <Button asChild variant="outline" size="sm">
            <a download="sonnely-image.png" href={imageUrl}>
              <Download size={16} aria-hidden="true" /> Download image
            </a>
          </Button>
        </figcaption>
      </figure>
    );

  if (audioUrl)
    return (
      <div className={"[[data-console-playground]_&]:flex [[data-console-playground]_&]:items-center [[data-console-playground]_&]:flex-wrap [[data-console-playground]_&]:[gap:.75rem]"} data-playground-audio-output>
        <audio controls src={audioUrl} aria-label="Synthesized speech" />
        <Button asChild variant="outline" size="sm">
          <a download="sonnely-speech.wav" href={audioUrl}>
            <Download size={16} aria-hidden="true" /> Download WAV
          </a>
        </Button>
      </div>
    );

  if (endpoint === "responses" || endpoint === "convert/file")
    return (
      <div className={playgroundMarkdownClass} data-playground-markdown>
        <MarkdownContent mode="static" disallowedElements={["img", "video", "audio", "source", "iframe"]} controls={false}>
          {text ?? ""}
        </MarkdownContent>
      </div>
    );

  const ranks = endpoint === "rerank" ? ranked.safeParse(data) : null;
  const embeddings = endpoint === "embeddings" ? vectors.safeParse(data) : null;
  const answers = endpoint === "systemone" ? decision.safeParse(data) : null;
  if (ranks?.success || embeddings?.success || answers?.success) {
    return (
      <>
        {ranks?.success && (
          <ol data-playground-result-list className={playgroundResultListClass} aria-label="Ranked documents">
            {ranks.data.map(({ index, relevance_score }) => (
              <li key={index}>
                <span>{documents?.[index] ?? `Document ${index + 1}`}</span>
                <strong>{relevance_score.toFixed(3)}</strong>
              </li>
            ))}
          </ol>
        )}
        {embeddings?.success && (
          <ul data-playground-result-list className={playgroundResultListClass} aria-label="Embedding vectors">
            {embeddings.data.map(({ index, embedding }) => (
              <li key={index}>
                <span>Input {index + 1}</span>
                <strong>{embedding.length} dimensions</strong>
              </li>
            ))}
          </ul>
        )}
        {answers?.success && (
          <dl data-playground-result-list className={playgroundResultListClass}>
            {Object.entries(answers.data).map(([key, value]) => (
              <div key={key}>
                <dt>{key === "decision" ? "Decision score" : key}</dt>
                <dd>{value.noul.toFixed(3)}</dd>
              </div>
            ))}
          </dl>
        )}
        {text && (
          <details className={"[[data-console-playground]_&_summary]:cursor-pointer [[data-console-playground]_&_summary]:[margin-block:.375rem]"} data-playground-raw-result>
            <summary>View raw JSON</summary>
            <pre tabIndex={0} aria-label="Raw response">
              <HighlightedCode source={text} language="json" />
            </pre>
          </details>
        )}
      </>
    );
  }

  return text ? <div data-playground-plain-result className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</div> : null;
}
