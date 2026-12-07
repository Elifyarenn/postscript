/**
 * Community mutations shared by every screen that shows a post or a member.
 * Toggles are optimistic across all cached lists and roll back on failure;
 * a second tap while one is pending is ignored so nothing is sent twice.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { api, errorMessage } from "@/api/client";
import type { Post } from "@/api/types";
import { deleteDraft, readDraft, writeDraft } from "@/lib/storage";
import { patchPostsIn, removePostIn, togglePatch, type PostPatch } from "./cache";

/** expo-router's typed hrefs are generated at build time; our paths are checked by links.ts. */
export function go(path: string): void {
  router.push(path as never);
}

/** Query keys whose payloads may contain posts. */
const POST_ROOTS = new Set(["feed", "community", "explore", "post", "profile-posts", "bookmarks"]);

function isPostQuery(key: readonly unknown[]): boolean {
  return typeof key[0] === "string" && POST_ROOTS.has(key[0]);
}

type Snapshot = [readonly unknown[], unknown][];

function applyEverywhere(client: QueryClient, update: <T>(data: T) => T): Snapshot {
  const snapshot = client.getQueriesData({ predicate: (query) => isPostQuery(query.queryKey) }) as Snapshot;
  for (const [key, data] of snapshot) {
    if (data !== undefined) client.setQueryData(key, update(data));
  }
  return snapshot;
}

function restore(client: QueryClient, snapshot: Snapshot): void {
  for (const [key, data] of snapshot) client.setQueryData(key, data);
}

export function usePostActions() {
  const client = useQueryClient();
  const pending = useRef(new Set<string>());

  const toggle = useCallback(
    async (post: Post, field: "like" | "repost" | "bookmark") => {
      const lock = `${post.id}:${field}`;
      if (pending.current.has(lock)) return;
      pending.current.add(lock);
      const on = field === "like" ? !post.viewerLiked : field === "repost" ? !post.viewerReposted : !post.viewerBookmarked;
      const patch: PostPatch = togglePatch(post, field, on);
      await client.cancelQueries({ predicate: (query) => isPostQuery(query.queryKey) });
      const snapshot = applyEverywhere(client, (data) => patchPostsIn(data, post.id, patch));
      void Haptics.selectionAsync().catch(() => {});
      try {
        await api(`/posts/${post.id}/${field}`, { method: on ? "POST" : "DELETE" });
        if (field === "bookmark") void client.invalidateQueries({ queryKey: ["bookmarks"] });
        if (field === "repost") void client.invalidateQueries({ queryKey: ["feed"] });
      } catch (error) {
        restore(client, snapshot);
        Alert.alert("İşlem tamamlanamadı", errorMessage(error));
      } finally {
        pending.current.delete(lock);
      }
    },
    [client],
  );

  const remove = useCallback(
    (post: Post, options: { asModerator?: boolean; onDone?: () => void } = {}) => {
      const moderator = options.asModerator && !post.isOwn;
      Alert.alert(
        moderator ? "Gönderiyi kaldır" : "Gönderiyi sil",
        moderator
          ? "Bu gönderi moderatör olarak kaldırılacak ve işlem kayda geçecek."
          : "Gönderiniz silinecek. Bu işlem geri alınamaz.",
        [
          { text: "Vazgeç", style: "cancel" },
          {
            text: moderator ? "Kaldır" : "Sil",
            style: "destructive",
            onPress: async () => {
              try {
                if (moderator) await api(`/posts/${post.id}/moderate`, { method: "POST" });
                else await api(`/posts/${post.id}`, { method: "DELETE" });
                applyEverywhere(client, (data) => removePostIn(data, post.id));
                void client.invalidateQueries({ predicate: (query) => isPostQuery(query.queryKey) });
                options.onDone?.();
              } catch (error) {
                Alert.alert("Silinemedi", errorMessage(error));
              }
            },
          },
        ],
      );
    },
    [client],
  );

  return { toggle, remove };
}

/** Follow / unfollow with the profile's counters moved at once and put back on failure. */
export function useFollow() {
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const follow = useCallback(
    async (username: string, on: boolean) => {
      if (busy === username) return false;
      setBusy(username);
      const key = ["profile", username];
      const previous = client.getQueryData(key);
      client.setQueryData(key, (data: { profile: { viewerFollows: boolean; followerCount: number } } | undefined) =>
        data
          ? {
              ...data,
              profile: {
                ...data.profile,
                viewerFollows: on,
                followerCount: Math.max(0, data.profile.followerCount + (on ? 1 : -1)),
              },
            }
          : data,
      );
      try {
        await api(`/members/${encodeURIComponent(username)}/follow`, { method: on ? "POST" : "DELETE" });
        void client.invalidateQueries({ queryKey: ["feed"] });
        void client.invalidateQueries({ queryKey: ["explore"] });
        return true;
      } catch (error) {
        client.setQueryData(key, previous);
        Alert.alert("Takip güncellenemedi", errorMessage(error));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [client, busy],
  );
  return { follow, busy };
}

/**
 * A text draft that survives leaving the screen, a sign-in detour or the app
 * being killed (§2.1). Cleared after a successful send.
 */
export function useDraft(scope: string) {
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState(false);
  // Message and anonymous-box drafts go to the keystore (see storage.ts)
  const key = scope;

  useEffect(() => {
    let cancelled = false;
    readDraft(key).then((saved) => {
      if (cancelled) return;
      if (saved) setText(saved);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => {
      if (text.trim()) void writeDraft(key, text);
      else void deleteDraft(key);
    }, 400);
    return () => clearTimeout(timer);
  }, [text, loaded, key]);

  const clear = useCallback(() => {
    setText("");
    void deleteDraft(key);
  }, [key]);

  return { text, setText, clear, loaded };
}
