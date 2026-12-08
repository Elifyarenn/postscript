/**
 * The two doors into the panel (D-409): `useView` reads one panel page's data,
 * `useTeamAction` runs one panel action. A successful action refreshes every
 * open view, since one action can change several pages (a transition moves an
 * article between queues).
 */
import { useCallback, useRef, useState } from "react";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { api, isApiError } from "@/api/client";
import type { ActionResult } from "@/api/types";

export type ViewParams = Record<string, string | number | null | undefined>;

export function useView<T>(name: string, params: ViewParams = {}, options: { enabled?: boolean } = {}): UseQueryResult<T> {
  const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== null && value !== undefined && value !== ""));
  return useQuery({
    queryKey: ["view", name, clean],
    queryFn: ({ signal }) => api<T>(`/team/views/${name}`, { query: clean, signal }),
    enabled: options.enabled ?? true,
    staleTime: 15_000,
  });
}

export type ActionFields = Record<string, string | number | boolean | null | undefined | string[]>;

/** An action's refusal; `fields` are the panel's per-field messages. */
export class ActionRefused extends Error {
  readonly fields?: Record<string, string[]>;
  constructor(message: string, fields?: Record<string, string[]>) {
    super(message);
    this.fields = fields;
  }
}

export function fieldErrorOf(error: unknown, name: string): string | null {
  if (error instanceof ActionRefused) return error.fields?.[name]?.[0] ?? null;
  if (isApiError(error)) return error.fields?.[name]?.[0] ?? null;
  return null;
}

export async function runTeamAction(name: string, input: ActionFields | FormData): Promise<ActionResult> {
  const result = await api<ActionResult>(`/team/actions/${name}`, {
    method: "POST",
    ...(input instanceof FormData ? { form: input } : { body: input }),
  });
  // A preview's typed answer or an ActionState that still carries an error
  if (result.result && "error" in result.result && result.result.error) {
    throw new ActionRefused(result.result.error, result.result.fieldErrors);
  }
  return result;
}

export function useTeamAction(name: string) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);
  const lock = useRef(false);

  const run = useCallback(
    async (input: ActionFields | FormData): Promise<ActionResult | null> => {
      if (lock.current) return null;
      lock.current = true;
      setPending(true);
      setError(null);
      setMessage(null);
      try {
        const result = await runTeamAction(name, input);
        setMessage(result.result?.success ?? "Kaydedildi.");
        await queryClient.invalidateQueries({ queryKey: ["view"] });
        return result;
      } catch (caught) {
        setError(caught);
        return null;
      } finally {
        lock.current = false;
        setPending(false);
      }
    },
    [name, queryClient],
  );

  return { run, pending, error, message, reset: () => (setError(null), setMessage(null)) };
}
