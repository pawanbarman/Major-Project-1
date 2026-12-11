export function FormError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
    >
      {error}
    </p>
  );
}

export function SubmitButton({
  pending,
  label,
  pendingLabel,
  className,
}: {
  pending: boolean;
  label: string;
  pendingLabel: string;
  className?: string;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className={className ? `${primaryButtonClass} ${className}` : primaryButtonClass}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

export const buttonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold transition-all disabled:opacity-60";

export const primaryButtonClass = `${buttonClass} bg-brand text-brand-ink hover:bg-brand-dark hover:-translate-y-px`;

export const ghostButtonClass = `${buttonClass} border-2 border-neutral-300 bg-transparent text-neutral-700 hover:bg-neutral-100`;

export const dangerButtonClass = `${buttonClass} bg-red-600 text-white hover:bg-red-500`;

export const cardClass = "glass-card card-creative";

export const badgeClass =
  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium";

export const lostBadgeClass = `${badgeClass} bg-lost-soft text-lost`;

export const foundBadgeClass = `${badgeClass} bg-found-soft text-found`;

export const inputClass =
  "w-full rounded-lg border border-neutral-300 bg-surface px-3 py-2 text-sm text-neutral-900 focus:border-brand focus:ring-2 focus:ring-brand/40";

export const labelClass = "flex flex-col gap-1 text-sm";

export const labelTextClass = "font-medium";
