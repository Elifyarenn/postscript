/** The çizer's contract page (D-288): the contract names their contribution. */
import { Stack } from "expo-router";
import { ViewScreen } from "@/components/kit";
import { ContractView, type ContractData } from "@/components/team/contract";
import { useView } from "@/lib/team";

export default function IllustratorContract() {
  const query = useView<ContractData>("cizer.overview");
  return (
    <>
      <Stack.Screen options={{ title: "Tasarımcı sözleşmesi" }} />
      <ViewScreen query={query}>{(data) => <ContractView data={data} />}</ViewScreen>
    </>
  );
}
