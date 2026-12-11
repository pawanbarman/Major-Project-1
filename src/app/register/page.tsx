import RegisterForm from "./register-form";
import { cardClass } from "@/components/FormParts";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-sm flex-col justify-center px-4 py-8">
      <div className={`${cardClass} p-6`}>
        <h1 className="text-2xl font-semibold">Create an account</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Open access is immediate. If an administrator has already registered
          your campus email, sign in instead.
        </p>
        <RegisterForm next={next} />
        <p className="mt-6 text-sm text-neutral-600">
          Already registered?{" "}
          <a className="underline" href="/login">
            Sign in
          </a>
        </p>
      </div>
    </main>
  );
}
