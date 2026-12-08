import { LayoutDashboard, ListChecks, SquarePen, TicketCheck, Users, type LucideIcon } from 'lucide-react';
import type { Permission } from '../auth/permissions';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Match the path exactly; otherwise nested paths (e.g. "/tickets/INC-1001") also match. */
  end: boolean;
  /** Shown only to users whose role has this permission (the pages and the API check it too). */
  permission: Permission;
}

/** Primary navigation. Each user sees the items their role allows. */
export const primaryNav: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true, permission: 'ticket:view_all' },
  { label: 'Tickets', to: '/tickets', icon: ListChecks, end: false, permission: 'ticket:view_all' },
  { label: 'My Tickets', to: '/my-tickets', icon: TicketCheck, end: false, permission: 'ticket:view_own' },
  { label: 'Create Ticket', to: '/tickets/new', icon: SquarePen, end: true, permission: 'ticket:create' },
  { label: 'Users', to: '/users', icon: Users, end: true, permission: 'user:view' },
];
