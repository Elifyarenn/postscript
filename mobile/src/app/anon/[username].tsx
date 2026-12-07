/**
 * Old per-member anonymous links (before D-185 there was one box per member)
 * now lead to the magazine's single box.
 */
import { Redirect } from "expo-router";

export default function LegacyAnonLink() {
  return <Redirect href={"/anon" as never} />;
}
