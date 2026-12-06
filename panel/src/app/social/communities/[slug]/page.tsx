import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/guard";
import { canModerateCommunity } from "@/lib/auth/rbac";
import { readCsrfToken } from "@/lib/csrf";
import { isAppError } from "@/lib/errors";
import { getCommunity } from "@/services/communities";
import { listCommunityPosts } from "@/services/posts";
import { getMemberSettings } from "@/services/social";
import { Alert, Card, PageHeader } from "@/components/ui";
import { PostComposer, PostList } from "@/components/social";
import { MembershipButton } from "@/components/communities";
import { MagazineArticleList } from "@/components/magazine";
import { isCategoryCommunity, listCategoryArticles } from "@/services/article-profiles";

export const metadata = { title: "Topluluk" };

export default async function CommunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sekme?: string }>;
}) {
  const { user } = await requireSession();
  const csrfToken = (await readCsrfToken()) ?? "";
  const { slug } = await params;

  const community = await getCommunity({ ...user }, decodeURIComponent(slug)).catch((error: unknown) => {
    if (isAppError(error) && error.status === 404) notFound();
    throw error;
  });
  // A category's community also lists that category's published articles (D-405)
  const isCategory = await isCategoryCommunity(community.name);
  const showArticles = isCategory && (await searchParams).sekme === "yazilar";
  const [posts, settings, magazineArticles] = await Promise.all([
    showArticles ? Promise.resolve([]) : listCommunityPosts({ ...user }, community.id),
    getMemberSettings({ ...user }),
    showArticles ? listCategoryArticles(community.name) : Promise.resolve([]),
  ]);
  const base = `/social/communities/${encodeURIComponent(community.slug)}`;

  return (
    <>
      <p className="mb-4 text-sm">
        <Link href="/social?sekme=topluluklar" className="text-accent hover:underline">
          ← Topluluklar
        </Link>
      </p>
      <PageHeader
        title={community.name}
        description={community.description ?? undefined}
        actions={
          <MembershipButton community={community} csrfToken={csrfToken} canJoin={settings.username !== null} />
        }
      />

      <div className="space-y-6">
        <p className="text-sm text-muted">{community.memberCount} üye</p>

        {community.archived ? (
          <Alert tone="warning">Bu topluluk arşivlendi; yeni üye ve gönderi kabul etmiyor.</Alert>
        ) : !settings.username ? (
          <Alert tone="info">
            Katılmak ve paylaşmak için{" "}
            <Link href="/social/settings" className="underline">
              bir kullanıcı adı seçin
            </Link>
            .
          </Alert>
        ) : community.isMember ? (
          <Card>
            <PostComposer csrfToken={csrfToken} community={{ id: community.id, slug: community.slug }} />
          </Card>
        ) : (
          <Alert tone="info">Bu toplulukta paylaşmak için önce katılın.</Alert>
        )}

        {isCategory && (
          <nav className="profile-tabs fit-line" aria-label="Topluluk sekmeleri">
            <Link href={base} aria-current={showArticles ? undefined : "page"}>
              Gönderiler
            </Link>
            <Link href={`${base}?sekme=yazilar`} aria-current={showArticles ? "page" : undefined}>
              Dergi Yazıları
            </Link>
          </nav>
        )}

        <Card>
          {showArticles ? (
            <MagazineArticleList articles={magazineArticles} empty="Bu kategoride henüz yayımlanmış yazı yok." />
          ) : (
            <PostList
              posts={posts}
              csrfToken={csrfToken}
              empty="Bu toplulukta henüz gönderi yok."
              canModerate={canModerateCommunity(user)}
            />
          )}
        </Card>
      </div>
    </>
  );
}
