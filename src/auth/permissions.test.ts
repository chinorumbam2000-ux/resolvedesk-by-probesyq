import { describe, expect, it } from 'vitest';
import { primaryNav } from '../config/navigation';
import { PERMISSIONS, ROLE_PERMISSIONS, USER_ROLES, can, homePathFor } from './permissions';

describe('can', () => {
  it.each([
    ['requester', ['ticket:create', 'ticket:view_own']],
    [
      'analyst',
      [
        'ticket:create',
        'ticket:create_on_behalf',
        'ticket:view_all',
        'ticket:assign',
        'ticket:change_status',
        'ticket:change_priority',
        'ticket:add_note',
        'ticket:escalate',
        'ticket:resume',
        'ticket:resolve',
        'ticket:close',
      ],
    ],
  ] as const)('grants a %s exactly its permissions', (role, granted) => {
    for (const permission of PERMISSIONS) expect(can({ role }, permission)).toBe((granted as readonly string[]).includes(permission));
  });

  it('gives an administrator every support permission plus user visibility (but no requester-only view)', () => {
    for (const permission of PERMISSIONS) expect(can({ role: 'admin' }, permission)).toBe(permission !== 'ticket:view_own');
  });

  it('grants nothing without a user or with an unknown role', () => {
    expect(can(null, 'ticket:view_own')).toBe(false);
    expect(can(undefined, 'ticket:create')).toBe(false);
    expect(can({ role: 'superuser' as never }, 'ticket:view_all')).toBe(false);
  });

  it('never lets a requester perform an analyst action', () => {
    for (const permission of ['ticket:assign', 'ticket:change_status', 'ticket:change_priority', 'ticket:add_note', 'ticket:escalate', 'ticket:resolve', 'ticket:close'] as const) {
      expect(can({ role: 'requester' }, permission)).toBe(false);
    }
  });

  it('covers every role', () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...USER_ROLES].sort());
  });
});

describe('navigation by role', () => {
  const labels = (role: (typeof USER_ROLES)[number]) => primaryNav.filter((item) => can({ role }, item.permission)).map((item) => item.label);

  it('shows requesters My Tickets and Create Ticket only', () => {
    expect(labels('requester')).toEqual(['My Tickets', 'Create Ticket']);
  });

  it('shows analysts the dashboard, queue and Create Ticket', () => {
    expect(labels('analyst')).toEqual(['Dashboard', 'Tickets', 'Create Ticket']);
  });

  it('adds Users for administrators', () => {
    expect(labels('admin')).toEqual(['Dashboard', 'Tickets', 'Create Ticket', 'Users']);
  });

  it('sends each role to its home page after signing in', () => {
    expect(homePathFor({ role: 'requester' })).toBe('/my-tickets');
    expect(homePathFor({ role: 'analyst' })).toBe('/');
    expect(homePathFor({ role: 'admin' })).toBe('/');
  });
});
