import { createBrowserRouter, createHashRouter } from 'react-router';
import { SIGN_IN_PATH } from '../auth/session';
import { ROOT_ROUTE_ID } from '../auth/useCurrentUser';
import { AppShell } from '../components/layout/AppShell';
import { InitialLoading } from '../components/layout/InitialLoading';
import { IS_DEMO } from '../config/runtime';
import { DemoEntryPage } from '../demo/DemoEntryPage';
import { GuidedIncidentsPage } from '../demo/simulations/GuidedIncidentsPage';
import { guidedIncidentsLoader } from '../demo/simulations/guidedIncidentsLoader';
import { DashboardPage } from '../pages/DashboardPage';
import { DataErrorPage } from '../pages/DataErrorPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RouteErrorPage } from '../pages/RouteErrorPage';
import { SignInPage } from '../pages/SignInPage';
import { TicketsPage } from '../pages/TicketsPage';
import {
  createTicketLoader,
  dashboardLoader,
  myTicketsLoader,
  rootLoader,
  shouldRevalidateTicketDetail,
  shouldRevalidateTicketQueue,
  signInLoader,
  ticketDetailAction,
  ticketDetailLoader,
  ticketsLoader,
  usersLoader,
} from './loaders';

// Everything except the sign-in page is inside the application shell, whose
// loader requires a signed-in user (otherwise: redirect to sign in). Each
// page's loader also checks the user's role; the API enforces the same
// permissions on every request.
//
// The ticket workspace, the intake form and the less-used pages load their
// code on first visit (in parallel with the route's data), keeping the
// initial bundle small. Loaders and actions stay in the main bundle.
//
// Each page has DataErrorPage as its error boundary: if data cannot be
// loaded, or the user may not see it, the message appears inside the
// application shell and the navigation stays available.
//
// The full application uses ordinary paths (browser history); its server
// serves the page for every route. The static recruiter demo is served by
// GitHub Pages, which has no such fallback, so the demo alone routes with the
// URL hash (/resolvedesk-by-probesyq/#/tickets/INC-1001): refreshes and deep
// links then always load the page. Its entry page is the role selector.
const createRouter = IS_DEMO ? createHashRouter : createBrowserRouter;
const EntryPage = IS_DEMO ? DemoEntryPage : SignInPage;
// The demo's guided incidents (src/demo/simulations): no such page in the full application.
const demoRoutes = IS_DEMO
  ? [{ path: 'guided', Component: GuidedIncidentsPage, loader: guidedIncidentsLoader, ErrorBoundary: DataErrorPage }]
  : [];

export const router = createRouter([
  {
    path: SIGN_IN_PATH,
    Component: EntryPage,
    loader: signInLoader,
    ErrorBoundary: RouteErrorPage,
    hydrateFallbackElement: <InitialLoading />,
  },
  {
    id: ROOT_ROUTE_ID,
    path: '/',
    Component: AppShell,
    loader: rootLoader,
    ErrorBoundary: RouteErrorPage,
    hydrateFallbackElement: <InitialLoading />,
    children: [
      { index: true, Component: DashboardPage, loader: dashboardLoader, ErrorBoundary: DataErrorPage },
      {
        path: 'tickets',
        Component: TicketsPage,
        loader: ticketsLoader,
        shouldRevalidate: shouldRevalidateTicketQueue,
        ErrorBoundary: DataErrorPage,
      },
      {
        path: 'my-tickets',
        loader: myTicketsLoader,
        lazy: { Component: async () => (await import('../pages/MyTicketsPage')).MyTicketsPage },
        ErrorBoundary: DataErrorPage,
      },
      {
        path: 'tickets/new',
        loader: createTicketLoader,
        lazy: { Component: async () => (await import('../pages/CreateTicketPage')).CreateTicketPage },
        ErrorBoundary: DataErrorPage,
      },
      {
        path: 'tickets/:ticketId',
        loader: ticketDetailLoader,
        action: ticketDetailAction,
        shouldRevalidate: shouldRevalidateTicketDetail,
        lazy: { Component: async () => (await import('../pages/TicketDetailPage')).TicketDetailPage },
        ErrorBoundary: DataErrorPage,
      },
      {
        path: 'users',
        loader: usersLoader,
        lazy: { Component: async () => (await import('../pages/UsersPage')).UsersPage },
        ErrorBoundary: DataErrorPage,
      },
      ...demoRoutes,
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
