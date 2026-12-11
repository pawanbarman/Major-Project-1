"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login, type AuthFormState } from "@/lib/actions/auth";
import {
  FormError,
  inputClass,
  labelClass,
  labelTextClass,
  SubmitButton,
} from "@/components/FormParts";

const initialState: AuthFormState = { error: null };

export default function LoginForm({ next, reset }: { next: string; reset: boolean }) {
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <>
      {reset ? (
        <p
          role="status"
          className="mt-4 rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          Password updated. Sign in with your new password.
        </p>
      ) : null}

      <form action={formAction} className="mt-6 flex flex-col gap-4">
      {next !== "/" ? <input type="hidden" name="next" value={next} /> : null}
      <FormError error={state.error} />
      <label className={labelClass}>
        <span className={labelTextClass}>Email</span>
        <input
          className={inputClass}
          type="email"
          name="email"
          required
          autoComplete="email"
        />
      </label>
      <label className={labelClass}>
        <span className={labelTextClass}>Password</span>
        <input
          className={inputClass}
          type="password"
          name="password"
          required
          autoComplete="current-password"
        />
      </label>
      <SubmitButton pending={pending} label="Sign in" pendingLabel="Signing in" className="w-full" />

      <p className="text-sm">
        <Link href="/forgot-password" className="text-neutral-600 underline">
          Forgot your password?
        </Link>
      </p>
    </form>
    </>
  );
}
