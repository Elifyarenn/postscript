/**
 * New post or reply (B1/B4). The draft is kept per target so a sign-in detour
 * or a crash does not lose it; the post being answered stays in view; the
 * button locks while sending so a double tap cannot post twice. The server's
 * length, rate-limit, ban and moderation answers are shown as they come.
 */
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import type { Thread } from "@/api/types";
import { MAX_POST_LENGTH, type CreatedPost } from "@/api/community-types";
import { Avatar, Body, Button, Caps, Notice } from "@/components/ui";
import { charactersLeft } from "@/components/community/cache";
import { useCommunities } from "@/components/community/communities-list";
import { useDraft } from "@/components/community/hooks";
import { SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, fonts, radius, space } from "@/theme";

const UUID = /^[0-9a-f-]{36}$/;

export default function ComposeScreen() {
  const params = useLocalSearchParams<{ replyTo?: string; community?: string }>();
  const replyTo = params.replyTo && UUID.test(params.replyTo) ? params.replyTo : null;
  const { signedIn, me } = useSession();
  const client = useQueryClient();
  const draft = useDraft(replyTo ? `reply.${replyTo}` : params.community ? `community.${params.community}` : "post");
  const [communitySlug, setCommunitySlug] = useState<string | null>(params.community ?? null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parent = useQuery({
    queryKey: ["post", replyTo],
    queryFn: () => api<Thread>(`/posts/${replyTo}`),
    enabled: signedIn && !!replyTo,
  });
  const communities = useCommunities(signedIn && !replyTo);
  const joined = (communities.data?.communities ?? []).filter((community) => community.isMember && !community.archived);
  const chosen = joined.find((community) => community.slug === communitySlug) ?? null;

  if (!signedIn) {
    return <SignInGate title="Paylaşmak için giriş yapın" body="Yazdığınız taslak bu cihazda saklanır." returnTo="/" />;
  }

  const left = charactersLeft(draft.text, MAX_POST_LENGTH);
  const empty = draft.text.trim().length === 0;
  const banned = me?.isBanned ?? false;

  async function submit() {
    if (sending || empty || left < 0) return;
    setSending(true);
    setError(null);
    try {
      await api<CreatedPost>("/posts", {
        method: "POST",
        body: { body: draft.text, replyToId: replyTo, communityId: replyTo ? null : (chosen?.id ?? null) },
      });
      draft.clear();
      void client.invalidateQueries({ queryKey: ["feed"] });
      if (replyTo) void client.invalidateQueries({ queryKey: ["post", replyTo] });
      if (chosen) void client.invalidateQueries({ queryKey: ["community", chosen.slug] });
      void client.invalidateQueries({ queryKey: ["profile-posts"] });
      router.back();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: replyTo ? "Yanıtla" : "Yeni gönderi" }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.paper }}
        contentContainerStyle={{ padding: space.lg, gap: space.md }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {replyTo && parent.data ? (
          <View style={styles.parent} accessible accessibilityLabel={`Yanıtladığınız gönderi, @${parent.data.post.author.username}: ${parent.data.post.body}`}>
            <Avatar username={parent.data.post.author.username} url={parent.data.post.author.avatarUrl} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={styles.parentHandle}>@{parent.data.post.author.username}</Text>
              <Body numberOfLines={4}>{parent.data.post.body}</Body>
            </View>
          </View>
        ) : null}
        {banned ? <Notice tone="danger" title="Hesabınız kısıtlı">Topluluk kurallarına aykırılık nedeniyle şu an paylaşım yapamazsınız.</Notice> : null}
        <TextInput
          accessibilityLabel={replyTo ? "Yanıtınız" : "Gönderiniz"}
          value={draft.text}
          onChangeText={draft.setText}
          placeholder={replyTo ? "Yanıtınızı yazın…" : "Ne düşünüyorsunuz?"}
          placeholderTextColor={colors.muted}
          multiline
          autoFocus
          style={styles.input}
          textAlignVertical="top"
          editable={!sending}
        />
        <Text style={[styles.counter, left < 0 && { color: colors.danger }]} accessibilityLiveRegion="polite">
          {left < 0 ? `${-left} karakter fazla` : `${left} karakter kaldı`}
        </Text>

        {!replyTo && joined.length > 0 ? (
          <View style={{ gap: space.sm }}>
            <Caps>Toplulukta paylaş (isteğe bağlı)</Caps>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              <Chip label="Akışta" active={!chosen} onPress={() => setCommunitySlug(null)} />
              {joined.map((community) => (
                <Chip key={community.id} label={`ps/${community.name}`} active={chosen?.id === community.id} onPress={() => setCommunitySlug(community.slug)} />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label={replyTo ? "Yanıtla" : "Paylaş"} onPress={() => void submit()} loading={sending} disabled={empty || left < 0 || banned} />
        <Body muted>Gönderiler topluluk kurallarına tabidir. @kullanıcıadı yazarak bir üyeden bahsedebilirsiniz.</Body>
      </ScrollView>
    </>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: colors.accent, borderColor: colors.accent }]}
    >
      <Text style={[styles.chipText, active && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  parent: { flexDirection: "row", gap: space.sm, padding: space.md, backgroundColor: colors.surface, borderRadius: radius.md, borderLeftWidth: 3, borderLeftColor: colors.rule },
  parentHandle: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  input: {
    minHeight: 160,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 25,
    color: colors.ink,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
  },
  counter: { alignSelf: "flex-end", fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  chip: { minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.rule, justifyContent: "center" },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.accent },
});
