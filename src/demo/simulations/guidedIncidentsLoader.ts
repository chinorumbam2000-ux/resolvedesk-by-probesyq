import { redirect, type LoaderFunctionArgs } from 'react-router';
import { can, homePathFor } from '../../auth/permissions';
import { requireUser } from '../../auth/session';
import { demoTicketService } from '../demoTicketService';

/** The guided incidents (support team only; requesters go to their own tickets). */
export async function guidedIncidentsLoader({ request }: LoaderFunctionArgs) {
  const user = await requireUser(request);
  if (!can(user, 'ticket:view_all')) throw redirect(homePathFor(user));
  return { simulations: demoTicketService().listSimulations(), canWork: can(user, 'ticket:add_note') };
}
