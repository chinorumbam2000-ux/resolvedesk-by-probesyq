import { createBrowserRouter } from 'react-router';
import { ROOT_ROUTE_ID } from '../auth/useCurrentUser';
import { AppShell } from '../components/layout/AppShell';
import { InitialLoading } from '../components/layout/InitialLoading';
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
export const router = createBrowserRouter([
  {
    path: '/sign-in',
    Component: SignInPage,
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
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
