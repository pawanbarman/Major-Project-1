import Link from "next/link";
import ResetPasswordForm from "./reset-password-form";
import { cardClass } from "@/components/FormParts";

// Public by design: a signed-out visitor arriving from an email link has no
// session, and the proxy does not guard this path.
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const token = String((await searchParams).token ?? "");

  if (!token) {
    return (
      <main className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-sm flex-1 flex-col justify-center px-4 py-8">
        <div className={`${cardClass} p-6`}>
          <h1 className="text-2xl font-semibold">Reset your password</h1>
          <p className="mt-2 text-sm text-neutral-600">
            This link is missing its token. Request a new one and open the link
            straight from the email.
          </p>
          <p className="mt-6">
            <Link href="/forgot-password" className="underline">
              Request a new link
            </Link>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-sm flex-1 flex-col justify-center px-4 py-8">
      <div className={`${cardClass} p-6`}>
        <h1 className="text-2xl font-semibold">Choose a new password</h1>
        <p className="mt-1 text-sm text-neutral-600">
          The link works once and expires in 30 minutes. Signing in anywhere
          else will require the new password.
        </p>
        <ResetPasswordForm token={token} />
      </div>
    </main>
  );
}
