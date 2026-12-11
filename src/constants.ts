export const CATEGORIES = [
  "electronics",
  "id-cards",
  "keys",
  "notebooks",
  "books",
  "clothing",
  "sports",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  electronics: "Electronics",
  "id-cards": "ID cards",
  keys: "Keys",
  notebooks: "Notebooks & stationery",
  books: "Books",
  clothing: "Clothing",
  sports: "Sports equipment",
  other: "Other",
};

// A post saved as "other" carries the writer's own label in customCategory.
export function categoryLabel(
  category: string,
  customCategory?: string | null,
): string {
  if (category === "other" && customCategory) return customCategory;
  return CATEGORY_LABELS[category as Category] ?? category;
}

// Edit this list to match the real campus. It is the single source of truth
// for the post form, the feed filter, and the seed script.
export const LOCATIONS = [
  "Main Library",
  "Department Library",
  "Cafeteria",
  "Student Centre",
  "Lecture Halls",
  "Laboratory Block",
  "Exam Hall",
  "Auditorium",
  "Admin Block",
  "Gymnasium",
  "Sports Complex",
  "Hostel",
  "Parking Area",
  "Bus Stop",
  "Other",
] as const;

export type Location = (typeof LOCATIONS)[number];

// A post saved as "Other" carries the writer's own label in customLocation.
export function locationLabel(
  location: string,
  customLocation?: string | null,
): string {
  if (location === "Other" && customLocation) return customLocation;
  return location;
}
