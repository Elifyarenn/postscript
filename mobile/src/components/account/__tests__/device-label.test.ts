import { deviceLabel } from "../device-label";

describe("deviceLabel", () => {
  it("names the app, browsers and unknown agents", () => {
    expect(deviceLabel("PostScript-Mobile/1.0.0 (ios)")).toBe("PostScript uygulaması (iOS)");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/120 Safari/537")).toBe("Chrome · Windows");
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17) Version/17 Safari/604")).toBe("Safari · iOS");
    expect(deviceLabel(null)).toBe("Bilinmeyen cihaz");
  });
});
