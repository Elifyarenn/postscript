/** Sözleşmem: the writer's contract, uploads and documents. */
import { Stack } from "expo-router";
import { ViewScreen } from "@/components/kit";
import { ContractView, type ContractData } from "@/components/team/contract";
import { useView } from "@/lib/team";

export default function WriterAgreement() {
  const query = useView<ContractData>("writer.agreement");
  return (
    <>
      <Stack.Screen options={{ title: "Sözleşme ve belgeler" }} />
      <ViewScreen query={query}>{(data) => <ContractView data={data} />}</ViewScreen>
    </>
  );
}
