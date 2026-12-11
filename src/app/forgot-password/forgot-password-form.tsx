"use client";

import { useActionState } from "react";
import { requestPasswordReset, type PasswordFormState } from "@/lib/actions/password";
import {
  FormError,
  inputClass,
  labelClass,
  labelTextClass,
  SubmitButton,
} from "@/components/FormParts";

const initialState: PasswordFormState = { error: null };

export default function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, initialState);

  // The same panel is shown whether or not the address is registered, so the
  // page cannot be used to find out who has an account.
  if (state.sent) {
    return (
      <div
        role="status"
        className="mt-6 rounded border border-neutral-200 bg-surface p-4 text-sm"
      >
        {state.message}
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-4">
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
      <SubmitButton pending={pending} label="Send reset link" pendingLabel="Sending" className="w-full" />
    </form>
  );
}