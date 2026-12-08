import { Link, useLocation } from 'react-router';
import { can, type AuthUser } from '../../auth/permissions';
import { primaryNav, type NavItem } from '../../config/navigation';
import { BrandLockup } from './BrandLockup';

interface SidebarProps {
  user: AuthUser;
  /** Called after a navigation link is chosen (closes the mobile drawer). */
  onNavigate?: () => void;
}

const matches = (item: NavItem, pathname: string) =>
  pathname === item.to || (!item.end && pathname.startsWith(`${item.to}/`));

/** The most specific matching item wins, so "/tickets/new" highlights Create Ticket only. */
function activeItem(items: readonly NavItem[], pathname: string): NavItem | undefined {
  return items
    .filter((item) => matches(item, pathname))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

export function Sidebar({ user, onNavigate }: SidebarProps) {
  const { pathname } = useLocation();
  const items = primaryNav.filter((item) => can(user, item.permission));
  // A requester's ticket pages (/tickets/INC-…) belong under My Tickets.
  const active = activeItem(items, pathname) ?? (pathname.startsWith('/tickets/') ? items.find((i) => i.to === '/my-tickets') : undefined);

  return (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 shrink-0 items-center border-b border-slate-200 px-5">
        <BrandLockup />
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
          {can(user, 'ticket:view_all') ? 'Support desk' : 'Service requests'}
        </p>
        <ul className="space-y-1">
          {items.map((item) => {
            const isActive = item === active;
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={onNavigate}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600',
                    isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
                  ].join(' ')}
                >
                  <Icon
                    className={`size-[18px] shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400 group-hover:text-slate-600'}`}
                    aria-hidden="true"
                  />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="shrink-0 border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
        <p className="font-medium text-slate-600">Application Support</p>
        <p>EHR · LIS · Interfaces</p>
      </div>
    </div>
  );
}
