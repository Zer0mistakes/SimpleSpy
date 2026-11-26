import type { ReactNode } from 'react';
import { useTheme } from '../theme/ThemeContext';

interface PaneProps {
  title: string;
  icon?: ReactNode;
  active?: boolean;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function Pane({
  title,
  icon,
  active = false,
  actions,
  className = '',
  bodyClassName = '',
  children,
}: PaneProps) {
  const { prefs } = useTheme();

  return (
    <section
      className={`group/pane flex flex-col min-h-0 min-w-0 rounded-[10px] border-2 bg-th-base/90 overflow-hidden transition-colors ${
        prefs.blur ? 'backdrop-blur-md' : ''
      } ${
        active
          ? 'border-th-accent'
          : 'border-th-surface0 hover:border-th-accent/70 focus-within:border-th-accent'
      } ${className}`}
    >
      <header className="h-[26px] shrink-0 px-2.5 bg-th-mantle/90 border-b border-th-surface0 flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1.5 text-[11px] text-th-subtext min-w-0">
          <span className="text-th-accent font-bold">❯</span>
          {icon}
          <span className="truncate">{title}</span>
        </div>
        {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
      </header>
      <div className={`flex-1 min-h-0 overflow-y-auto ${bodyClassName}`}>{children}</div>
    </section>
  );
}
