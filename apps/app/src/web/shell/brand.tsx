export function Brand({ href = "/", onClick }: { href?: string; onClick?: () => void }) {
  return (
    <a href={href} data-shell-brand aria-label="Sonnely" onClick={onClick}>
      <span data-shell-brand-icon aria-hidden="true" />
      <span data-shell-brand-wordmark aria-hidden="true" />
    </a>
  );
}
