import Link from "next/link";
import { guardPanel } from "@/lib/auth/guard";
import { manorGameReport } from "@/services/manor-game-stats";
import { Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Oyun istatistikleri" };

const number = (value: number) => value.toLocaleString("tr-TR");
const percent = (part: number, whole: number) =>
  whole > 0 ? `%${(Math.round((part / whole) * 1000) / 10).toLocaleString("tr-TR")}` : "—";

export default async function AdminManorGameStatsPage() {
  const { user } = await guardPanel("admin");
  const report = await manorGameReport({ ...user });

  return (
    <>
      <PageHeader
        title="Oyun istatistikleri"
        description="Malikâne oyununun nasıl oynandığı (D-396). Sayım sayı yayımlanınca başlar; önizleme ile editör ve admin oyunları sayılmaz. “Kişi”, oyunu o tarayıcıda ilk kez oynayanların sayısıdır; aynı kişi başka bir cihazda ikinci kez sayılır."
      />

      <Card className="mb-6">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Oynanış" value={number(report.plays)} note={`son 7 gün ${number(report.last7Plays)}`} />
          <Stat label="Kişi (tarayıcı)" value={number(report.players)} />
          <Stat label="Bir sona ulaşan" value={number(report.finished)} note={`oynanışların ${percent(report.finished, report.plays)}`} />
          <Stat label="“Meraklısına” açılışı" value={number(report.lore)} />
        </dl>
      </Card>

      <Card className="mb-6">
        <h2 className="mb-1 font-serif text-lg">Sonlar</h2>
        <p className="mb-3 text-sm text-muted">
          Hangi sona kaç kez ulaşıldığı. “Kişi”, o sona o tarayıcıda ilk kez ulaşanlardır.
        </p>
        <Table>
          <thead>
            <tr>
              <Th>Son</Th>
              <Th className="text-right">Ulaşılma</Th>
              <Th className="text-right">Kişi</Th>
              <Th className="text-right">Pay</Th>
            </tr>
          </thead>
          <tbody>
            {report.endings.map((ending) => (
              <tr key={ending.id}>
                <Td>
                  {ending.title}
                  {ending.verdict && <span className="block text-xs text-muted">{ending.verdict}</span>}
                </Td>
                <Td className="text-right tabular-nums">{number(ending.total)}</Td>
                <Td className="text-right tabular-nums">{number(ending.people)}</Td>
                <Td className="text-right tabular-nums">
                  {report.finished > 0 ? `%${ending.share.toLocaleString("tr-TR")}` : "—"}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card className="mb-6">
        <h2 className="mb-1 font-serif text-lg">Odalar</h2>
        <p className="mb-3 text-sm text-muted">
          Her odaya kaç kez girildiği; oyuncuların nerede vazgeçtiği buradan görülür.
        </p>
        <Table>
          <thead>
            <tr>
              <Th>Oda</Th>
              <Th className="text-right">Giriş</Th>
              <Th className="text-right">Oynanışlara oranı</Th>
            </tr>
          </thead>
          <tbody>
            {report.scenes.map((scene) => (
              <tr key={scene.id}>
                <Td>{scene.title}</Td>
                <Td className="text-right tabular-nums">{number(scene.arrivals)}</Td>
                <Td className="text-right tabular-nums">{percent(scene.arrivals, report.plays)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card className="mb-6">
        <h2 className="mb-1 font-serif text-lg">Gün gün</h2>
        {report.days.length === 0 ? (
          <EmptyState>
            Oyun henüz sayılmadı. Sayı yayımlanınca okurların oyunları burada görünür.{" "}
            <Link href="/admin/views" className="text-accent underline">
              Sayı görüntülenmeleri
            </Link>
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Gün</Th>
                <Th className="text-right">Oynanış</Th>
                <Th className="text-right">Bir sona ulaşan</Th>
              </tr>
            </thead>
            <tbody>
              {report.days.map((day) => (
                <tr key={day.day}>
                  <Td>{formatDate(day.day)}</Td>
                  <Td className="text-right tabular-nums">{number(day.plays)}</Td>
                  <Td className="text-right tabular-nums">{number(day.finished)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="font-serif text-2xl tabular-nums">{value}</dd>
      {note && <dd className="text-xs text-muted">{note}</dd>}
    </div>
  );
}
