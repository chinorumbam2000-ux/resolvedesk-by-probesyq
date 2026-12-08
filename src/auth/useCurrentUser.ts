import { useRouteLoaderData } from 'react-router';
import type { AuthUser } from './permissions';

/** Route id of the application shell, whose loader provides the signed-in user. */
export const ROOT_ROUTE_ID = 'root';

/** The signed-in user (inside the application shell, which requires one). */
export function useCurrentUser(): AuthUser {
  const data = useRouteLoaderData(ROOT_ROUTE_ID) as { user: AuthUser } | undefined;
  if (!data) throw new Error('useCurrentUser is only available inside the application shell.');
  return data.user;
}
