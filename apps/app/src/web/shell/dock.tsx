// spec/app/nav.md, "Story: Move around"
import { Menu, type LucideIcon } from "lucide-react";

export interface DockItem {
  id: string;
  title: string;
  path: string;
  Icon: LucideIcon;
}

export function MobileDock({
  items,
  current,
  menuOpen,
  controls,
  onNavigate,
  onToggleMenu,
}: {
  items: readonly DockItem[];
  current: string;
  menuOpen: boolean;
  controls: string;
  onNavigate: () => void;
  onToggleMenu: (button: HTMLButtonElement) => void;
}) {
  return (
    <nav data-shell-dock data-glass aria-label="Quick workspace navigation">
      {items.map(({ id, path, Icon, title }) => (
        <a key={id} href={path} data-shell-dock-item aria-current={id === current ? "page" : undefined} onClick={onNavigate}>
          <Icon size={20} aria-hidden />
          <span>{title}</span>
        </a>
      ))}
      <button data-shell-dock-item type="button" aria-expanded={menuOpen} aria-controls={controls} onClick={(event) => onToggleMenu(event.currentTarget)}>
        <Menu size={20} aria-hidden />
        <span>All pages</span>
      </button>
    </nav>
  );
}
