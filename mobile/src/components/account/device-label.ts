/** A short, readable device name from the user-agent string. */
export function deviceLabel(userAgent: string | null): string {
  if (!userAgent) return "Bilinmeyen cihaz";
  const app = /PostScript-Mobile\/[\d.]+ \((ios|android)\)/i.exec(userAgent);
  if (app) return `PostScript uygulaması (${app[1]?.toLowerCase() === "ios" ? "iOS" : "Android"})`;
  const os = /iPhone|iPad/.test(userAgent) ? "iOS" : /Android/.test(userAgent) ? "Android" : /Mac OS X/.test(userAgent) ? "macOS" : /Windows/.test(userAgent) ? "Windows" : /Linux/.test(userAgent) ? "Linux" : null;
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : null;
  return [browser, os].filter(Boolean).join(" · ") || "Tarayıcı";
}
