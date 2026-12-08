import { useLoaderData } from 'react-router';
import { ROLE_LABELS } from '../auth/permissions';
import { PageHeader } from '../components/ui/PageHeader';
import { APP_NAME } from '../config/app';
import type { usersLoader } from '../routes/loaders';

/**
 * Read-only list of user accounts and the support-team profiles they sign in
 * as (administrators only). Accounts are created by the demo seed; there is
 * deliberately no account editing here.
 */
export function UsersPage() {
  const { users, analysts } = useLoaderData<typeof usersLoader>();
  const profile = (id: string | null) => analysts.find((a) => a.id === id);

  return (
    <>
      <title>{`Users · ${APP_NAME}`}</title>
      <PageHeader
        title="Users"
        description="Accounts that can sign in to this demonstration, their roles and linked support-team profiles. Read-only."
      />

      <section aria-labelledby="users-title" className="mt-6 rounded-lg border border-slate-200 bg-white shadow-xs">
        <h2 id="users-title" className="sr-only">
          User accounts
        </h2>
        {/* Table on wider screens */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <caption className="sr-only">User accounts</caption>
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-2.5">Name</th>
                <th scope="col" className="px-3 py-2.5">Role</th>
                <th scope="col" className="px-3 py-2.5">Support-team profile</th>
                <th scope="col" className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => {
                const analyst = profile(user.analystId);
                return (
                  <tr key={user.id} className="align-top">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{user.displayName}</p>
                      <p className="font-mono text-xs break-all text-slate-500">{user.email}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-slate-800">{ROLE_LABELS[user.role]}</p>
                      <p className="text-xs text-slate-500">{user.jobTitle}</p>
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {analyst ? (
                        <>
                          <span className="font-mono text-xs text-slate-500">{analyst.id}</span> {analyst.name}
                        </>
                      ) : (
                        <span className="text-slate-500">None</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-700">{user.active ? 'Active' : 'Inactive'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Cards on narrow screens */}
        <ul className="divide-y divide-slate-100 md:hidden">
          {users.map((user) => {
            const analyst = profile(user.analystId);
            return (
              <li key={user.id} className="px-4 py-3.5 text-sm">
                <p className="font-medium text-slate-900">{user.displayName}</p>
                <p className="font-mono text-xs break-all text-slate-500">{user.email}</p>
                <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                  <dt className="text-slate-500">Role</dt>
                  <dd className="text-slate-800">
                    {ROLE_LABELS[user.role]} · {user.jobTitle}
                  </dd>
                  <dt className="text-slate-500">Profile</dt>
                  <dd className="text-slate-800">{analyst ? `${analyst.id} ${analyst.name}` : 'None'}</dd>
                  <dt className="text-slate-500">Status</dt>
                  <dd className="text-slate-800">{user.active ? 'Active' : 'Inactive'}</dd>
                </dl>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
