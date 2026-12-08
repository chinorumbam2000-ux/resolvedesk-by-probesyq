import { describe, expect, it } from 'vitest';
import { safeNextPath, signInPath } from './session';

describe('safeNextPath', () => {
  it('accepts paths on this site', () => {
    expect(safeNextPath('/tickets/INC-1021')).toBe('/tickets/INC-1021');
    expect(safeNextPath('/tickets?status=new')).toBe('/tickets?status=new');
  });

  it.each(['https://attacker.example/', '//attacker.example/x', '/\\attacker.example', 'javascript:alert(1)', '', null, undefined, '/sign-in', '/sign-in?next=/'])(
    'refuses %s (no open redirect, no loop)',
    (value) => {
      expect(safeNextPath(value)).toBeNull();
    },
  );
});

describe('signInPath', () => {
  it('returns to the page that needed a session', () => {
    expect(signInPath('http://localhost/tickets/INC-1021')).toBe('/sign-in?next=%2Ftickets%2FINC-1021');
    expect(signInPath('http://localhost/tickets?status=new')).toBe('/sign-in?next=%2Ftickets%3Fstatus%3Dnew');
  });

  it('explains an ended session', () => {
    expect(signInPath('http://localhost/my-tickets', true)).toBe('/sign-in?next=%2Fmy-tickets&reason=expired');
  });

  it('omits the home page', () => {
    expect(signInPath('http://localhost/')).toBe('/sign-in');
  });
});
