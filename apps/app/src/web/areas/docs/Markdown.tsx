// spec/app/docs/index.md, "Story: Read the documentation"
import { cn, focusRing } from "@repo/ui";
import { isValidElement, type ComponentProps, type ReactNode } from "react";
import { defaultComponents, type Components, type ExtraProps } from "streamdown";
import { slugify } from "../../../docs.ts";
import { MarkdownContent } from "../../syntax.tsx";

function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return textOf(node.props.children);
  }
  return "";
}

const DefaultCode = defaultComponents.code;
const TableHeaderCell = defaultComponents.th;

const inlineCodeClass = "rounded-compact bg-secondary px-[5px] py-0.5 text-[0.88em] leading-(--text-sm--line-height) wrap-anywhere";
const codeBodyClass = "max-h-none! overflow-x-auto border-border bg-background [scrollbar-width:thin] [&_pre]:m-0 [&_pre]:overflow-auto [&_pre]:rounded-sm [&_pre]:border-0 [&_pre]:bg-transparent [&_pre]:p-0 [&_pre]:text-[13px]/[1.6] [&_pre]:whitespace-pre-wrap [&_pre]:wrap-anywhere";

type DocsCodeProps = ComponentProps<typeof DefaultCode> & { "data-block"?: string };

function DocsCode({ className, ...props }: DocsCodeProps) {
  if (!("data-block" in props)) {
    return <DefaultCode {...props} className={cn(className, inlineCodeClass)} />;
  }

  const code = <DefaultCode {...props} className={cn(className, codeBodyClass)} />;
  const metastring = props.node?.properties?.metastring;
  const title =
    typeof metastring === "string" ? /(?:^|\s)title="([^"]+)"/.exec(metastring)?.[1] : undefined;
  if (title === undefined || className?.includes("language-") !== true) return code;
  return (
    <div data-docs-part="titled-code" className="relative max-w-full [&_[data-streamdown=code-block-header]>span]:invisible">
      {code}
      <div data-docs-part="code-title" className="pointer-events-none absolute top-0 left-3.5 z-1 flex h-10 items-center font-mono text-xs text-muted-foreground">{title}</div>
    </div>
  );
}

function DocsTable({ className, children, node: _node, ...props }: ComponentProps<"table"> & ExtraProps) {
  return (
    <div data-streamdown="table-wrapper">
      <div role="group" aria-label="Scrollable documentation table" tabIndex={0} className={focusRing}>
        <table {...props} className={cn(className, "w-full min-w-100 table-fixed divide-y divide-border text-sm [&_:is(td,th)]:wrap-anywhere [&_:not(pre)>code]:[font-size:inherit]")} data-streamdown="table">
          {children}
        </table>
      </div>
    </div>
  );
}

const proseClasses = [
  "text-[15px]/[1.68] [&_p]:my-3 [&_p]:text-[color-mix(in_srgb,var(--foreground)_84%,var(--muted-foreground))]",
  "[&_a]:text-ring [&_a]:underline [&_a]:underline-offset-3 [&_a]:wrap-break-word [&_:is(ol,ul)]:my-3 [&_:is(ol,ul)]:pl-6 [&_li+li]:mt-[9px]",
  "[&_blockquote]:my-5 [&_blockquote]:rounded-sm [&_blockquote]:border [&_blockquote]:border-l-[3px] [&_blockquote]:border-border [&_blockquote]:border-l-ring [&_blockquote]:bg-[color-mix(in_srgb,var(--card)_82%,var(--accent))] [&_blockquote]:px-4 [&_blockquote]:py-[13px] [&_blockquote]:text-muted-foreground [&_blockquote]:not-italic [&_blockquote>p]:m-0",
  "[&_:is([data-streamdown=ordered-list],[data-streamdown=unordered-list])]:list-outside [&_:is([data-streamdown=ordered-list],[data-streamdown=unordered-list])]:pl-[23px] [&_[data-streamdown=list-item]]:pl-1 [&_[data-streamdown=list-item]]:marker:tabular-nums [&_[data-streamdown=list-item]]:marker:text-ring",
];

const codeClasses = [
  "[&_[data-streamdown=code-block]]:mt-4 [&_[data-streamdown=code-block]]:mb-[21px] [&_[data-streamdown=code-block]]:max-w-full [&_[data-streamdown=code-block]]:rounded-[var(--radius)] [&_[data-streamdown=code-block]]:border-border [&_[data-streamdown=code-block]]:bg-card [&_[data-streamdown=code-block]]:shadow-[inset_0_1px_0_var(--effect-rim)]",
  "[&_[data-streamdown=code-block]]:[content-visibility:visible]! [&_[data-streamdown=code-block]]:[contain-intrinsic-size:none]!",
  "[&_[data-streamdown=code-block-header]]:h-10 [&_[data-streamdown=code-block-header]]:border-b [&_[data-streamdown=code-block-header]]:border-border [&_[data-streamdown=code-block-header]]:px-2.5 [&_[data-streamdown=code-block-header]]:text-muted-foreground",
  "[&_div:has(>[data-streamdown=code-block-actions])]:pointer-events-none [&_div:has(>[data-streamdown=code-block-actions])]:absolute [&_div:has(>[data-streamdown=code-block-actions])]:top-[5px] [&_div:has(>[data-streamdown=code-block-actions])]:right-2 [&_div:has(>[data-streamdown=code-block-actions])]:z-10 [&_div:has(>[data-streamdown=code-block-actions])]:flex [&_div:has(>[data-streamdown=code-block-actions])]:items-center",
  "[&_[data-streamdown=code-block-actions]]:pointer-events-auto [&_[data-streamdown=code-block-actions]]:border-border [&_[data-streamdown=code-block-actions]]:bg-popover [&_[data-streamdown=code-block-actions]]:py-0.5",
  "[&_[data-streamdown=code-block-copy-button]]:size-[22px] [&_[data-streamdown=code-block-copy-button]]:rounded-compact [&_[data-streamdown=code-block-copy-button]:is(:hover,:focus-visible)]:bg-accent [&_[data-streamdown=code-block-copy-button]:is(:hover,:focus-visible)]:text-ring",
];

const tableClasses = [
  "[&_[data-streamdown=table-wrapper]]:my-4 [&_[data-streamdown=table-wrapper]]:flex [&_[data-streamdown=table-wrapper]]:max-w-full [&_[data-streamdown=table-wrapper]]:flex-col [&_[data-streamdown=table-wrapper]]:gap-2 [&_[data-streamdown=table-wrapper]]:rounded-[var(--radius)] [&_[data-streamdown=table-wrapper]]:border [&_[data-streamdown=table-wrapper]]:border-border [&_[data-streamdown=table-wrapper]]:bg-card [&_[data-streamdown=table-wrapper]]:p-2",
  "[&_[data-streamdown=table-wrapper]>div:has(>table)]:max-h-none! [&_[data-streamdown=table-wrapper]>div:has(>table)]:min-w-0 [&_[data-streamdown=table-wrapper]>div:has(>table)]:max-w-full [&_[data-streamdown=table-wrapper]>div:has(>table)]:overflow-x-auto [&_[data-streamdown=table-wrapper]>div:has(>table)]:overflow-y-auto [&_[data-streamdown=table-wrapper]>div:has(>table)]:rounded-md [&_[data-streamdown=table-wrapper]>div:has(>table)]:border [&_[data-streamdown=table-wrapper]>div:has(>table)]:border-border [&_[data-streamdown=table-wrapper]>div:has(>table)]:bg-background [&_[data-streamdown=table-wrapper]>div:has(>table)]:[scrollbar-width:thin]",
];

const mdComponents: Components = {
  code: DocsCode,
  table: DocsTable,
  th: ({ className, ...props }) => <TableHeaderCell {...props} scope="col" className={cn(className, "bg-secondary text-xs tracking-code-controls text-muted-foreground uppercase")} />,
  h2: ({ children }) => <h2 id={slugify(textOf(children))} className="mt-[34px] mb-3 scroll-mt-[17px] [@media(width<=820px)]:scroll-mt-[33px] text-[clamp(24px,2.5vw,31px)] tracking-section-heading">{children}</h2>,
  h3: ({ children }) => <h3 id={slugify(textOf(children))} className="mt-7 mb-2.5 scroll-mt-[17px] [@media(width<=820px)]:scroll-mt-[33px] text-[21px]">{children}</h3>,
  a: ({ href = "", children }) => (
    <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noreferrer" : undefined}>
      {children}
    </a>
  ),
};

function dedentMarkdown(text: string) {
  let fence = "";
  return text
    .split("\n")
    .map((line) => {
      const marker = /^ {0,3}(```+|~~~+)/.exec(line)?.[1];
      if (fence !== "") {
        if (marker?.startsWith(fence[0])) fence = "";
        return line;
      }
      if (marker) {
        fence = marker[0];
        return line;
      }
      return line.startsWith("    ") ? line.slice(4) : line;
    })
    .join("\n");
}

export function Markdown({ lines }: { lines: string[] }) {
  const text = lines
    .join("\n")
    .trim()
    .replace(/\n(?=\d+\. \*\*)/g, "\n\n");
  if (text === "") return null;
  const dedented = dedentMarkdown(text);
  return (
    <div data-docs-part="prose" className={cn(proseClasses, codeClasses, tableClasses)}>
      <MarkdownContent
        components={mdComponents}
        mode="static"
        normalizeHtmlIndentation
        lineNumbers={false}
        controls={{ code: { copy: true, download: false }, table: false, image: false }}
      >
        {dedented}
      </MarkdownContent>
    </div>
  );
}
