import LoginForm from "./login-form";
import { cardClass } from "@/components/FormParts";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";
  const reset = params.reset === "1";

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-sm flex-col justify-center px-4 py-8">
      <div className={`${cardClass} p-6`}>
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Campus lost and found. Use your campus email, or the address an
          administrator registered for you.
        </p>
        <LoginForm next={next} reset={reset} />
        <p className="mt-6 text-sm text-neutral-600">
          No account yet?{" "}
          <a
            className="underline"
            href={`/register?next=${encodeURIComponent(next)}`}
          >
            Register
          </a>
        </p>
      </div>
    </main>
  );
}
