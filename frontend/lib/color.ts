function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Owners can pick any colour, so the text on it is chosen by contrast, not by hand. */
export function textOn(background: string): string {
  const light = luminance(background);
  const withWhite = 1.05 / (light + 0.05);
  const withInk = (light + 0.05) / (luminance("#13211b") + 0.05);
  return withWhite >= withInk ? "#ffffff" : "#13211b";
}
