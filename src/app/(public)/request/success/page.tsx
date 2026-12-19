import type { Metadata } from "next";
import { ReceiptView } from "@/components/ReceiptView";

export const metadata: Metadata = { title: "Demo request received" };

export default function SuccessPage() {
  return (
    <div className="container-page py-16 md:py-24">
      <ReceiptView />
    </div>
  );
}
