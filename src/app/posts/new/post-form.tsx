"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { CATEGORIES, CATEGORY_LABELS, LOCATIONS } from "@/constants";
import { createPost, type PostFormState } from "@/lib/actions/posts";
import {
  FormError,
  cardClass,
  foundBadgeClass,
  inputClass,
  labelClass,
  labelTextClass,
  lostBadgeClass,
  SubmitButton,
} from "@/components/FormParts";

const initialState: PostFormState = { error: null };

const fileInputClass = `${inputClass} file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-neutral-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-neutral-700`;

export default function PostForm({
  today,
  type,
}: {
  today: string;
  type: "lost" | "found";
}) {
  const [state, formAction, pending] = useActionState(createPost, initialState);
  const [preview, setPreview] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const lost = type === "lost";

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function onPhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPreview(file ? URL.createObjectURL(file) : null);
  }

  return (
    <form action={formAction} className="mt-6 flex w-full flex-col gap-4">
      <FormError error={state.error} />

      <input type="hidden" name="type" value={type} />
      <div className={`${cardClass} flex items-center gap-3 p-4`}>
        <span className={lost ? lostBadgeClass : foundBadgeClass}>
          {lost ? "Lost" : "Found"}
        </span>
        <p className="text-sm text-neutral-600">
          {lost
            ? "You are reporting an item you lost."
            : "You are reporting an item you found."}
        </p>
      </div>

      <div className={`${cardClass} p-4`}>
        <h2 className="text-sm font-semibold">Item details</h2>
        <div className="mt-3 flex flex-col gap-4">
          <label className={labelClass}>
            <span className={labelTextClass}>Title</span>
            <input
              className={inputClass}
              name="title"
              required
              maxLength={120}
              placeholder="Black wireless earbuds case"
            />
          </label>

          <label className={labelClass}>
            <span className={labelTextClass}>Description</span>
            <textarea
              className={inputClass}
              name="description"
              required
              maxLength={2000}
              rows={5}
              placeholder="Colour, brand, distinguishing marks, and anything that would confirm this is yours."
            />
            <span className="text-xs text-neutral-600">
              Be specific. A clear description is what gets an item returned.
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className={labelClass}>
              <span className={labelTextClass}>Category</span>
              <select
                className={inputClass}
                name="category"
                required
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="" disabled>
                  Choose
                </option>
                {CATEGORIES.map((option) => (
                  <option key={option} value={option}>
                    {CATEGORY_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              <span className={labelTextClass}>Location</span>
              <select
                className={inputClass}
                name="location"
                required
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              >
                <option value="" disabled>
                  Choose
                </option>
                {LOCATIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <label className={labelClass}>
              <span className={labelTextClass}>Date lost or found</span>
              <input
                className={inputClass}
                type="date"
                name="dateLostOrFound"
                required
                max={today}
                defaultValue={today}
              />
            </label>
          </div>

          {category === "other" ? (
            <label className={labelClass}>
              <span className={labelTextClass}>Your category</span>
              <input
                className={inputClass}
                name="customCategory"
                required
                maxLength={60}
                placeholder="e.g. Umbrella, Water bottle"
              />
            </label>
          ) : null}

          {location === "Other" ? (
            <label className={labelClass}>
              <span className={labelTextClass}>Your location</span>
              <input
                className={inputClass}
                name="customLocation"
                required
                maxLength={60}
                placeholder="e.g. Football Ground, Rooftop"
              />
            </label>
          ) : null}
        </div>
      </div>

      <div className={`${cardClass} p-4`}>
        <h2 className="text-sm font-semibold">Photo (optional)</h2>
        <label className={`${labelClass} mt-3`}>
          <span className={labelTextClass}>Choose a photo</span>
          <input
            className={fileInputClass}
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={onPhotoChange}
          />
          <span className="text-xs text-neutral-600">
            JPEG, PNG, or WebP, up to 5 MB. Stored as a compressed WebP.
          </span>
        </label>
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
          <img
            src={preview}
            alt="Selected photo preview"
            className="mt-3 h-48 w-full rounded-lg border border-neutral-200 object-cover"
          />
        ) : null}
      </div>

      <SubmitButton
        pending={pending}
        label="Publish post"
        pendingLabel="Publishing"
        className="w-full"
      />
    </form>
  );
}
