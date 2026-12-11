"use client";

import { useActionState } from "react";
import { resetPassword, type PasswordFormState } from "@/lib/actions/password";
import {
  FormError,
  inputClass,
  labelClass,
  labelTextClass,
  SubmitButton,
} from "@/components/FormParts";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth";

const initialState: PasswordFormState = { error: null };

export default function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(resetPassword, initialState);

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormError error={state.error} />
      <label className={labelClass}>
        <span className={labelTextClass}>New password</span>
        <input
          className={inputClass}
          type="password"
          name="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
        />
        <span className="text-xs text-neutral-600">
          At least {MIN_PASSWORD_LENGTH} characters.
        </span>
      </label>
      <SubmitButton pending={pending} label="Set new password" pendingLabel="Saving" className="w-full" />
    </form>
  );
}