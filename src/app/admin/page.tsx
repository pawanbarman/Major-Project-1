import Link from "next/link";
import { redirect } from "next/navigation";
import type { QueryFilter } from "mongoose";
import type { UserDoc } from "@/models/User";
import User, { ROLES } from "@/models/User";
import { ready } from "@/lib/ready";
import { assertAdmin } from "@/lib/session";
import { setUserRole, setUserStatus } from "@/lib/actions/admin";
import { CreateUserForm, CsvImportForm } from "./admin-forms";

const ROLE_LABELS: Record<(typeof ROLES)[number], string> = {
  student: "Student",
  staff: "Staff",
  admin: "Administrator",
};

function RowActions({
  target,
  self,
}: {
  target: { id: string; role: string; status: string };
  self: boolean;
}) {
  const suspended = target.status === "suspended";
  const admin = target.role === "admin";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={setUserStatus}>
        <input type="hidden" name="userId" value={target.id} />
        <input
          type="hidden"
          name="status"
          value={suspended ? "active" : "suspended"}
        />
        <button
          type="submit"
          disabled={self}
          className="rounded border border-neutral-300 px-2 py-1 text-xs disabled:opacity-50"
        >
          {suspended ? "Reactivate" : "Suspend"}
        </button>
      </form>

      <form action={setUserRole}>
        <input type="hidden" name="userId" value={target.id} />
        <input type="hidden" name="role" value={admin ? "student" : "admin"} />
        <button
          type="submit"
          disabled={self}
          className="rounded border border-neutral-300 px-2 py-1 text-xs disabled:opacity-50"
        >
          {admin ? "Demote" : "Promote"}
        </button>
      </form>

      {self ? (
        <span className="text-xs text-neutral-500">That is you</span>
      ) : null}
    </div>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; notice?: string; error?: string }>;
}) {
  // The proxy already refuses a non-admin, but the page checks too. A proxy is
  // routing, not authorisation. assertAdmin also gives us the caller, which is
  // how the row controls know which row is "you".
  const me = await assertAdmin().catch(() => null);
  if (!me) redirect("/");

  const params = await searchParams;
  const q = (params.q ?? "").trim();

  await ready();

  const query: QueryFilter<UserDoc> = q
    ? {
        $or: [
          { name: { $regex: q, $options: "i" } },
          { email: { $regex: q, $options: "i" } },
          { studentId: { $regex: q, $options: "i" } },
          { department: { $regex: q, $options: "i" } },
        ],
      }
    : {};

  const users = await User.find(query).sort({ createdAt: -1 }).limit(200).lean().exec();
  const selfId = String(me._id);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">Administration</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Manage the accounts that can use this site.
      </p>

      {params.notice ? (
        <p
          role="status"
          className="mt-4 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
        >
          {params.notice.replaceAll("+", " ")}
        </p>
      ) : null}
      {params.error ? (
        <p
          role="alert"
          className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {params.error.replaceAll("+", " ")}
        </p>
      ) : null}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">People</h2>

        <form action="/admin" method="get" className="mt-3 flex gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder="Search name, email, department, or student ID"
            className="w-full max-w-sm rounded border border-neutral-300 bg-surface px-3 py-2 text-sm text-neutral-900"
          />
          <button
            type="submit"
            className="rounded bg-brand px-3 py-2 text-sm font-medium text-brand-ink"
          >
            Search
          </button>
          {q ? (
            <Link href="/admin" className="px-2 py-2 text-sm underline">
              Clear
            </Link>
          ) : null}
        </form>

        <p className="mt-2 text-xs text-neutral-500">
          {users.length} shown{users.length === 200 ? ", the cap for this page" : ""}.
        </p>

        <div className="mt-3 overflow-x-auto rounded-xl border border-neutral-200 bg-surface p-4">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-xs text-neutral-500">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Source</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Joined</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={String(user._id)} className="border-b border-neutral-100 align-top">
                  <td className="py-2 pr-3">
                    {user.name}
                    {user.department ? (
                      <span className="block text-xs text-neutral-500">{user.department}</span>
                    ) : null}
                    {user.studentId ? (
                      <span className="block text-xs text-neutral-500">{user.studentId}</span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">{user.email}</td>
                  <td className="py-2 pr-3">
                    {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}
                  </td>
                  <td className="py-2 pr-3 text-neutral-600">{user.source}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={
                        user.status === "active" ? "text-emerald-700" : "text-red-700"
                      }
                    >
                      {user.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-neutral-600">
                    {user.createdAt.toISOString().slice(0, 10)}
                  </td>
                  <td className="py-2">
                    <RowActions
                      target={{
                        id: String(user._id),
                        role: String(user.role),
                        status: String(user.status),
                      }}
                      self={String(user._id) === selfId}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {users.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-600">No account matches that search.</p>
        ) : null}
      </section>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">Create one account</h2>
          <div className="mt-3">
            <CreateUserForm />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Import a roster</h2>
          <div className="mt-3">
            <CsvImportForm />
          </div>
        </section>
      </div>
    </main>
  );
}
