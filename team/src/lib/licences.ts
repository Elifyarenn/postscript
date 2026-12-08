/** Media licence kinds (schema `license_type`); an empty one blocks publishing (D-268). */
export const LICENSE_OPTIONS = [
  { value: "own_work", label: "Kendi eseri" },
  { value: "cc0", label: "CC0" },
  { value: "cc_by", label: "CC BY" },
  { value: "stock_licensed", label: "Lisanslı stok" },
  { value: "permission_letter", label: "İzin yazısı" },
  { value: "contract_pdf", label: "Sözleşme (PDF)" },
  { value: "other", label: "Diğer" },
];
