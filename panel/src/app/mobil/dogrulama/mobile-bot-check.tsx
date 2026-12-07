"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef } from "react";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

type TurnstileRender = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
};

/** Sends `{ token }`, or `{ disabled: true }` when Turnstile is not configured. */
function send(message: Record<string, unknown>) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

export function MobileBotCheck({ siteKey, action }: { siteKey: string | null; action: string }) {
  const container = useRef<HTMLDivElement>(null);
  const rendered = useRef(false);

  const render = useCallback(() => {
    const api = (window as unknown as { turnstile?: TurnstileRender }).turnstile;
    if (!siteKey || !api || !container.current || rendered.current) return;
    rendered.current = true;
    api.render(container.current, {
      sitekey: siteKey,
      action,
      language: "tr",
      callback: (token: string) => send({ token }),
      "error-callback": () => send({ error: true }),
      "expired-callback": () => send({ expired: true }),
    });
  }, [siteKey, action]);

  useEffect(() => {
    // The registration endpoint skips the check while no key is set (D-111)
    if (!siteKey) send({ disabled: true });
    else render();
  }, [siteKey, render]);

  if (!siteKey) return <p>Doğrulama gerekmiyor.</p>;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onLoad={render} />
      <div ref={container} />
    </>
  );
}
