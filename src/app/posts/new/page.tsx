import PostForm from "./post-form";

export default async function NewPostPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const params = await searchParams;
  const type = params.type === "found" ? "found" : "lost";
  const lost = type === "lost";
  const today = new Date().toISOString().slice(0, 10);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">
        {lost ? "Report a lost item" : "Report a found item"}
      </h1>
      <p className="mt-1 max-w-prose text-sm text-neutral-600">
        {lost
          ? "Tell us what you lost. Anyone who has found it can message you privately."
          : "Tell us what you found. Anyone who has lost it can message you privately."}
      </p>
      <PostForm today={today} type={type} />
    </main>
  );
}
