// Kept apart from ui.tsx because server pages need it too.

const BUTTON = {
  main: "bg-nova text-white hover:bg-nova-dark",
  plain: "border border-field bg-card text-ink hover:bg-nova-wash",
  quiet: "text-nova hover:bg-nova-wash",
  danger: "border border-bad bg-card text-bad hover:bg-bad-wash",
};
export type ButtonLook = keyof typeof BUTTON;

export function buttonClass(look: ButtonLook = "main") {
  return `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${BUTTON[look]}`;
}
