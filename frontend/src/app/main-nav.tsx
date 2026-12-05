import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { useActiveLinkInView } from './use-active-link-in-view';

const NAV_ITEMS = [
  { to: '/', label: 'Tickets', end: true },
  { to: '/digest', label: 'Blog digest', end: false },
  { to: '/connectors', label: 'Connectors', end: false },
  { to: '/settings', label: 'Settings', end: false },
];

export function MainNav() {
  const ref = useActiveLinkInView<HTMLElement>();

  return (
    // Four items don't fit beside the account on a phone: the row scrolls sideways instead of wrapping.
    <nav
      ref={ref}
      aria-label="Main"
      className="-mx-1 flex min-w-0 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none]"
    >
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground',
              isActive && 'bg-accent text-foreground',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
