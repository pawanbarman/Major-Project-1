"use client";

import { useActionState } from "react";
import {
  createUser,
  importUsers,
  type AdminFormState,
  type ImportRow,
} from "@/lib/actions/admin";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth";
import {
  FormError,
  inputClass,
  labelClass,
  labelTextClass,
  SubmitButton,
} from "@/components/FormParts";

const blank: AdminFormState = { error: null };

function Notice({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
    >
      {message}
    </p>
  );
}

const outcomeClass: Record<ImportRow["outcome"], string> = {
  created: "text-emerald-700",
  updated: "text-neutral-700",
  failed: "text-red-700",
};

export function CreateUserForm() {
  const [state, formAction, pending] = useActionState(createUser, blank);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError error={state.error} />
      <Notice message={state.notice} />

      <label className={labelClass}>
        <span className={labelTextClass}>Name</span>
        <input className={inputClass} name="name" required />
      </label>
      <label className={labelClass}>
        <span className={labelTextClass}>Email</span>
        <input className={inputClass} type="email" name="email" required />
      </label>
      <label className={labelClass}>
        <span className={labelTextClass}>Role</span>
        <select className={inputClass} name="role" defaultValue="student">
          <option value="student">Student</option>
          <option value="staff">Staff</option>
          <option value="admin">Administrator</option>
        </select>
      </label>
      <label className={labelClass}>
        <span className={labelTextClass}>Department (optional)</span>
        <input className={inputClass} name="department" />
      </label>
      <label className={labelClass}>
        <span className={labelTextClass}>Student ID (optional)</span>
        <input className={inputClass} name="studentId" />
      </label>
      <label className={labelClass}>
        <span className={labelTextClass}>
          Temporary password (optional, at least {MIN_PASSWORD_LENGTH} characters)
        </span>
        <input
          className={inputClass}
          type="password"
          name="password"
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
        />
        <span className="text-xs text-neutral-600">
          Left blank, the account is created without a known password and its
          owner signs in by resetting by email.
        </span>
      </label>

      <SubmitButton pending={pending} label="Create account" pendingLabel="Creating" />
    </form>
  );
}

export function CsvImportForm() {
  const [state, formAction, pending] = useActionState(importUsers, blank);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError error={state.error} />
      <Notice message={state.notice} />

      <label className={labelClass}>
        <span className={labelTextClass}>Roster CSV</span>
        <input className={inputClass} type="file" name="file" accept=".csv,text/csv" required />
        <span className="text-xs text-neutral-600">
          Header row required. <code>email</code> and <code>name</code> must be
          present; <code>role</code>, <code>department</code>,{" "}
          <code>studentId</code>, and <code>tempPassword</code> are optional. A
          matching email updates the existing account instead of creating a
          duplicate. Download a{" "}
          <a href="/admin-user-template.csv" className="underline">
            template
          </a>
          .
        </span>
      </label>

      <SubmitButton pending={pending} label="Import roster" pendingLabel="Importing" />

      {state.report && state.report.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-xs text-neutral-500">
                <th className="py-1 pr-3">Line</th>
                <th className="py-1 pr-3">Email</th>
                <th className="py-1 pr-3">Result</th>
                <th className="py-1">Detail</th>
              </tr>
            </thead>
            <tbody>
              {state.report.map((row) => (
                <tr key={`${row.line}-${row.email}`} className="border-b border-neutral-100">
                  <td className="py-1 pr-3 text-neutral-500">{row.line}</td>
                  <td className="py-1 pr-3">{row.email}</td>
                  <td className={`py-1 pr-3 ${outcomeClass[row.outcome]}`}>{row.outcome}</td>
                  <td className="py-1 text-neutral-600">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </form>
  );
}