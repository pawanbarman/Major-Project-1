import Link from "next/link";
import ForgotPasswordForm from "./forgot-password-form";
import { cardClass } from "@/components/FormParts";

export default function ForgotPasswordPage() {
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-sm flex-1 flex-col justify-center px-4 py-8">
      <div className={`${cardClass} p-6`}>
        <h1 className="text-2xl font-semibold">Reset your password</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Enter the address you signed up with and we will email you a link.
        </p>
        <ForgotPasswordForm />
        <p className="mt-6 text-sm text-neutral-600">
          <Link href="/login" className="underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
