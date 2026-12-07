/**
 * The web paths the mobile app opens itself when installed (D-406). Shared by
 * the iOS association file; the app's Android intent filters list the same.
 * The verification and reset links are here so an e-mailed link returns to
 * the app; everything else is the magazine and the community.
 */
export const MOBILE_LINK_PATHS = [
  "/magazine/*",
  "/social/*",
  "/verify-email*",
  "/reset-password*",
] as const;
