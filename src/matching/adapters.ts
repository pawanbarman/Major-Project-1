import { categoryLabel, locationLabel } from "../constants";
import { extractAttributes } from "./mlFeatures";

export interface MatchReport {
  item: {
    category: string | null;
    title: string | null;
    description: string | null;
    imageUrl: string | null;
    color: string | null;
    brand: string | null;
    model: string | null;
    uniqueFeatures: string | null;
    condition: string | null;
    size: string | null;
  };
  location: string | null;
  dateTime: string | null;
}

export interface MatchReportInput {
  title?: string | null;
  description?: string | null;
  category?: string | null;
  customCategory?: string | null;
  location?: string | null;
  customLocation?: string | null;
  date?: string | null;
  dateTime?: string | null;
  dateLostOrFound?: Date | string | null;
  photoUrl?: string | null;
  imageUrl?: string | null;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  return value || null;
}

export function toMatchReport(input: MatchReportInput): MatchReport {
  const title = input.title ?? "";
  const description = input.description ?? "";
  const attributes = extractAttributes(title, description);

  const category =
    input.category == null
      ? null
      : categoryLabel(input.category, input.customCategory);
  const location =
    input.location == null
      ? null
      : locationLabel(input.location, input.customLocation);

  return {
    item: {
      category,
      title: title || null,
      description: description || null,
      imageUrl: input.imageUrl ?? input.photoUrl ?? null,
      color: attributes.color,
      brand: attributes.brand,
      model: attributes.model,
      uniqueFeatures: attributes.unique_feature,
      condition: attributes.condition,
      size: attributes.size,
    },
    location,
    dateTime: toIso(input.date ?? input.dateTime ?? input.dateLostOrFound),
  };
}
