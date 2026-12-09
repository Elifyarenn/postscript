/** The issue's game, played inside the app through the site's game page (D-412). */
import { useLocalSearchParams } from "expo-router";
import { Empty } from "@/components/ui";
import { InAppWeb } from "@/components/magazine/in-app-web";

export default function GameScreen() {
  const params = useLocalSearchParams<{ number: string }>();
  const issue = Number(params.number);
  if (!Number.isInteger(issue) || issue < 1) return <Empty title="Oyun bulunamadı" />;
  return <InAppWeb path={`/oyun?sayi=${issue}`} issue={issue} title="Oyun" />;
}
