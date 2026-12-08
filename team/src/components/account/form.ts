/**
 * Small helpers shared by the account forms: the server's per-field messages
 * and a pending lock so a double tap cannot send a form twice (§2.2).
 */
import { useCallback, useRef, useState } from "react";
import { errorMessage, isApiError } from "@/api/client";

export function fieldError(error: unknown, name: string): string | null {
  if (!isApiError(error) || !error.fields) return null;
  return error.fields[name]?.[0] ?? null;
}

/** The form-level message, unless every problem already sits under a field. */
export function formError(error: unknown, fields: string[] = []): string | null {
  if (!error) return null;
  if (isApiError(error) && error.fields && fields.some((name) => error.fields?.[name]?.length)) return null;
  return errorMessage(error);
}

export function useSubmit<T>(run: () => Promise<T>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const lock = useRef(false);

  const submit = useCallback(async (): Promise<T | undefined> => {
    if (lock.current) return undefined;
    lock.current = true;
    setPending(true);
    setError(null);
    try {
      return await run();
    } catch (caught) {
      setError(caught);
      return undefined;
    } finally {
      lock.current = false;
      setPending(false);
    }
  }, [run]);

  return { submit, pending, error, setError };
}

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const USERNAME_CHANGE_DAYS = 30;
export const MAX_BIO_LENGTH = 2000;
export const MAX_INTERESTS = 5;
/** The request body limit for both pictures together (panel profile-limits). */
export const MAX_PROFILE_UPLOAD_BYTES = 4 * 1024 * 1024;

/** The fixed interest list from panel/src/lib/interests.ts (D-149). */
export const INTERESTS = [
  { id: "sanat", label: "sanat" },
  { id: "edebiyat", label: "edebiyat" },
  { id: "muzik", label: "müzik" },
  { id: "film", label: "film" },
  { id: "dizi", label: "dizi" },
  { id: "kitap", label: "kitap" },
  { id: "oyun", label: "oyun" },
  { id: "moda", label: "moda" },
  { id: "bilim", label: "bilim" },
  { id: "tarih", label: "tarih" },
  { id: "psikoloji", label: "psikoloji" },
  { id: "gundem", label: "gündem" },
] as const;

/** YYYY-MM-DD and a real calendar day; the server checks the age. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** Inserts the dashes while the birth date is typed as digits. */
export function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}
