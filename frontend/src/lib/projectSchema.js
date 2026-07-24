// Rachivo Phase 2 — project schema, options, formatters

export const SCOPE_OPTIONS = [
  {
    key: "single_item",
    label: "Single Item / Small Task",
    tagline: "One wall, one ceiling, one wardrobe, one flooring area or another single job.",
    items: [
      "One Wall", "One Ceiling", "One Wardrobe", "One Modular Kitchen",
      "One Flooring Area", "One Installation Job", "Other Small Requirement",
    ],
  },
  {
    key: "single_room",
    label: "Single Room",
    tagline: "One complete room — bedroom, kitchen, bathroom, office and more.",
    rooms: ["Bedroom", "Living Room", "Dining Room", "Kitchen", "Bathroom", "Office Room", "Other Room"],
  },
  {
    key: "multi_room",
    label: "Multiple Rooms",
    tagline: "Select 2 or more rooms to renovate together.",
    rooms: ["Bedroom", "Living Room", "Dining Room", "Kitchen", "Bathroom", "Office Room", "Balcony", "Study", "Kids Room", "Other Room"],
  },
  {
    key: "complete_property",
    label: "Complete Property",
    tagline: "Home, villa, office, shop, restaurant or commercial property.",
    property_types: ["Complete Home", "Villa", "Apartment", "Office", "Shop", "Restaurant", "Commercial Property", "Other Property"],
  },
  {
    key: "custom",
    label: "Custom Project",
    tagline: "Doesn't fit above — describe your project in your own words.",
  },
];

export const BUDGET_OPTIONS = [
  { key: "unknown", label: "I don't know my budget yet" },
  { key: "under_25k", label: "Under ₹25,000" },
  { key: "25k_50k", label: "₹25,000 – ₹50,000" },
  { key: "50k_1L", label: "₹50,000 – ₹1,00,000" },
  { key: "1L_3L", label: "₹1,00,000 – ₹3,00,000" },
  { key: "3L_5L", label: "₹3,00,000 – ₹5,00,000" },
  { key: "5L_10L", label: "₹5,00,000 – ₹10,00,000" },
  { key: "above_10L", label: "Above ₹10,00,000" },
  { key: "custom", label: "Custom budget (enter amount)" },
];

export const BUDGET_LABEL = Object.fromEntries(BUDGET_OPTIONS.map((b) => [b.key, b.label]));

export const QUALITY_OPTIONS = [
  { key: "basic", label: "Basic" },
  { key: "standard", label: "Standard" },
  { key: "premium", label: "Premium" },
];

export const TIMELINE_PREF_OPTIONS = [
  { key: "urgent", label: "Urgent (start ASAP)" },
  { key: "standard", label: "Standard" },
  { key: "flexible", label: "Flexible" },
];

export const STATUS_LABEL = {
  draft: "Draft",
  published: "Published",
  under_review: "Under Review",
  matching: "Matching",
  active: "Active",
  completed: "Completed",
  cancelled: "Archived",
};

export const STATUS_TONE = {
  draft: "bg-neutral-100 text-neutral-700 border-neutral-300",
  published: "bg-[#c65d47]/10 text-[#7a3423] border-[#c65d47]/30",
  under_review: "bg-amber-50 text-amber-800 border-amber-300",
  matching: "bg-blue-50 text-blue-800 border-blue-300",
  active: "bg-emerald-50 text-emerald-800 border-emerald-300",
  completed: "bg-neutral-900 text-white border-neutral-900",
  cancelled: "bg-neutral-200 text-neutral-600 border-neutral-300",
};

export function scopeLabel(scope) {
  if (!scope) return "—";
  const opt = SCOPE_OPTIONS.find((o) => o.key === scope.category);
  const base = opt?.label || scope.category;
  if (scope.category === "single_item") return scope.item_type ? `${base} · ${scope.item_type}` : base;
  if (scope.category === "single_room") return scope.room_type ? `${base} · ${scope.room_type}` : base;
  if (scope.category === "multi_room" && scope.rooms?.length) return `${base} · ${scope.rooms.length} rooms`;
  if (scope.category === "complete_property" && scope.property_type) return `${base} · ${scope.property_type}`;
  if (scope.category === "custom") return `${base}`;
  return base;
}
