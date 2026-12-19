const KEY = "appAppearance";

export const BACKGROUNDS = [
  { id: "white", label: "White", hex: "#ffffff" },
  { id: "cream", label: "Warm Cream", hex: "#fdf8f2" },
  { id: "mint", label: "Soft Mint", hex: "#f2fbf7" },
  { id: "sky", label: "Soft Sky", hex: "#f3f8fc" },
  { id: "rose", label: "Soft Rose", hex: "#fdf4f6" },
  { id: "lavender", label: "Lavender", hex: "#f7f4fc" },
];

export const ACCENTS = [
  { id: "teal", label: "Teal", hex: "#0f766e" },
  { id: "forest", label: "Forest", hex: "#15803d" },
  { id: "terracotta", label: "Terracotta", hex: "#c2410c" },
  { id: "rose", label: "Rose", hex: "#be123c" },
  { id: "plum", label: "Plum", hex: "#7e22ce" },
  { id: "indigo", label: "Indigo", hex: "#3730a3" },
  { id: "slate", label: "Slate", hex: "#334155" },
];

export const TITLES = ["Daily Notes", "Study Tasks", "Grocery List", "My Journal"];

export const DEFAULT_APPEARANCE = {
  theme: "system", // "system" | "light" | "dark"
  background: "white",
  accent: "teal",
  size: "normal", // "normal" | "large"
  appTitle: "Daily Notes",
};

export function getAppearance() {
  try {
    return { ...DEFAULT_APPEARANCE, ...(JSON.parse(localStorage.getItem(KEY)) || {}) };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function applyAppearance(prefs) {
  const next = { ...DEFAULT_APPEARANCE, ...prefs };
  const root = document.documentElement;

  if (next.theme === "light" || next.theme === "dark") {
    root.setAttribute("data-theme", next.theme);
  } else {
    root.removeAttribute("data-theme");
  }

  root.setAttribute("data-bg", next.background || "white");
  root.setAttribute("data-accent", next.accent || "teal");
  root.setAttribute("data-size", next.size || "normal");
  document.title = next.appTitle || "Daily Notes";

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const bgObj = BACKGROUNDS.find((b) => b.id === next.background);
    meta.setAttribute("content", next.theme === "dark" ? "#141210" : bgObj?.hex || "#ffffff");
  }
  return next;
}

export function saveAppearance(prefs) {
  const next = applyAppearance(prefs);
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
