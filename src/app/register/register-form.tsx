"use client";

import { useActionState } from "react";
import { register, type AuthFormState } from "@/lib/actions/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth";
import {
  FormError,
  inputClass,
  labelClass,
  labelTextClass,
  SubmitButton,
} from "@/components/FormParts";

const initialState: AuthFormState = { error: null };

export default function RegisterForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(register, initialState);

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-4">
      {next !== "/" ? <input type="hidden" name="next" value={next} /> : null}
      <FormError error={state.error} />
      <label className={labelClass}>
        <span className={labelTextClass}>Full name</span>
        <input className={inputClass} name="name" required autoComplete="name" />
      </label>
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
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
        />
        <span className="text-xs text-neutral-600">
          At least {MIN_PASSWORD_LENGTH} characters.
        </span>
      </label>
      <label className={labelClass}>
        <span className={labelTextClass}>I am a</span>
        <select className={inputClass} name="role" defaultValue="student">
          <option value="student">Student</option>
          <option value="staff">Staff member</option>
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
      <SubmitButton
        pending={pending}
        label="Create account"
        pendingLabel="Creating account"
        className="w-full"
      />
    </form>
  );
}
