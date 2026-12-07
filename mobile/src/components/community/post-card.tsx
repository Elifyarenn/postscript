/**
 * A community post as on the web card (B1): avatar, @handle, role, relative
 * time (full date for screen readers), reply/community context, text with
 * linked mentions and the four actions. The overflow holds report, delete
 * (own) and remove (moderators); each confirms before it acts.
 */
import { memo, useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Bookmark, Heart, MessageCircle, MoreHorizontal, Repeat2 } from "lucide-react-native";
import type { Post } from "@/api/types";
import { Avatar, IconButton, RoleBadge } from "@/components/ui";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { webUrlFor } from "@/lib/links";
import { useSession } from "@/lib/session";
import { fullDate, relativeTime } from "@/lib/time";
import { colors, fonts, space } from "@/theme";
import { go, usePostActions } from "./hooks";
import { segmentPostBody } from "./post-text";
import { ActionSheet, type SheetAction } from "./widgets";

type Props = {
  post: Post;
  /** On the thread screen the main post is not itself a link. */
  linked?: boolean;
  onRemoved?: () => void;
};

function PostCardInner({ post, linked = true, onRemoved }: Props) {
  const { me } = useSession();
  const requireAuth = useRequireAuth();
  const { toggle, remove } = usePostActions();
  const [menu, setMenu] = useState(false);
  const open = () => go(`/post/${post.id}`);

  const actions: SheetAction[] = [
    {
      label: "Bağlantıyı paylaş",
      onPress: () => void Share.share({ message: webUrlFor({ kind: "post", id: post.id }) }),
    },
  ];
  if (!post.isOwn) {
    actions.push({ label: "Gönderiyi bildir", onPress: () => go(`/report?target=post&id=${post.id}`), destructive: true });
  }
  if (post.isOwn) {
    actions.push({ label: "Gönderiyi sil", onPress: () => remove(post, { onDone: onRemoved }), destructive: true });
  } else if (me?.canModerate) {
    actions.push({ label: "Moderatör olarak kaldır", onPress: () => remove(post, { asModerator: true, onDone: onRemoved }), destructive: true });
  }

  const when = relativeTime(post.createdAt);
  return (
    <Pressable
      onPress={linked ? open : undefined}
      disabled={!linked}
      accessibilityRole={linked ? "button" : undefined}
      accessibilityHint={linked ? "Gönderiyi ve yanıtlarını açar" : undefined}
      style={({ pressed }) => [styles.card, pressed && linked && { backgroundColor: colors.page }]}
    >
      {post.repostedBy ? (
        <View style={styles.context}>
          <Repeat2 size={14} color={colors.muted} />
          <Text style={styles.contextText}>@{post.repostedBy.username} yeniden paylaştı</Text>
        </View>
      ) : null}
      <View style={styles.row}>
        <Pressable onPress={() => go(`/u/${post.author.username}`)} accessibilityRole="link" accessibilityLabel={`@${post.author.username} profili`} hitSlop={4}>
          <Avatar username={post.author.username} url={post.author.avatarUrl} size={44} />
        </Pressable>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.head}>
            <Text style={styles.handle} numberOfLines={1} onPress={() => go(`/u/${post.author.username}`)}>
              @{post.author.username}
            </Text>
            <RoleBadge role={post.author.role} isMainEditor={post.author.isMainEditor} />
            <Text style={styles.time} accessibilityLabel={fullDate(post.createdAt)}>
              · {when}
            </Text>
          </View>
          {post.replyTo ? (
            <Text style={styles.contextText} onPress={() => go(`/post/${post.replyTo!.id}`)}>
              {post.replyTo.author ? `@${post.replyTo.author.username} kullanıcısına yanıt` : "Artık görünmeyen bir gönderiye yanıt"}
            </Text>
          ) : null}
          {post.community ? (
            <Text style={styles.community} onPress={() => go(`/community/${post.community!.slug}`)} accessibilityRole="link">
              ps/{post.community.name}
            </Text>
          ) : null}
          <Text style={styles.body} selectable={!linked}>
            {segmentPostBody(post.body).map((segment, index) =>
              segment.type === "mention" ? (
                <Text key={index} style={styles.mention} onPress={() => go(`/u/${segment.username}`)} accessibilityRole="link">
                  {segment.value}
                </Text>
              ) : (
                <Text key={index}>{segment.value}</Text>
              ),
            )}
          </Text>
          <View style={styles.actions}>
            <Action
              label={`Yanıtla, ${post.replyCount} yanıt`}
              count={post.replyCount}
              icon={<MessageCircle size={20} color={colors.muted} />}
              onPress={() => {
                if (requireAuth(`/post/${post.id}`)) go(`/compose?replyTo=${post.id}`);
              }}
            />
            <Action
              label={post.viewerReposted ? `Yeniden paylaşımı geri al, ${post.repostCount}` : `Yeniden paylaş, ${post.repostCount}`}
              count={post.repostCount}
              active={post.viewerReposted}
              icon={<Repeat2 size={20} color={post.viewerReposted ? colors.success : colors.muted} />}
              onPress={() => requireAuth(`/post/${post.id}`) && void toggle(post, "repost")}
            />
            <Action
              label={post.viewerLiked ? `Beğeniyi geri al, ${post.likeCount}` : `Beğen, ${post.likeCount}`}
              count={post.likeCount}
              active={post.viewerLiked}
              icon={<Heart size={20} color={post.viewerLiked ? colors.wine : colors.muted} fill={post.viewerLiked ? colors.wine : "transparent"} />}
              onPress={() => requireAuth(`/post/${post.id}`) && void toggle(post, "like")}
            />
            <Action
              label={post.viewerBookmarked ? "Kaydedilenlerden çıkar" : "Kaydet"}
              active={post.viewerBookmarked}
              icon={<Bookmark size={20} color={post.viewerBookmarked ? colors.accent : colors.muted} fill={post.viewerBookmarked ? colors.accent : "transparent"} />}
              onPress={() => requireAuth(`/post/${post.id}`) && void toggle(post, "bookmark")}
            />
            <IconButton label="Diğer işlemler" icon={<MoreHorizontal size={20} color={colors.muted} />} onPress={() => setMenu(true)} />
          </View>
        </View>
      </View>
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
    </Pressable>
  );
}

function Action({ label, icon, count, active, onPress }: { label: string; icon: React.ReactNode; count?: number; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
    >
      {icon}
      {count !== undefined && count > 0 ? <Text style={styles.count}>{count}</Text> : null}
    </Pressable>
  );
}

export const PostCard = memo(PostCardInner);

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    backgroundColor: colors.paper,
  },
  row: { flexDirection: "row", gap: space.md },
  head: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  handle: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink, flexShrink: 1 },
  time: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  context: { flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 56, marginBottom: 4 },
  contextText: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  community: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.rule },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink },
  mention: { color: colors.wine, fontFamily: fonts.bodySemi },
  actions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginLeft: -space.sm },
  action: { minWidth: 48, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.sm },
  count: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});
