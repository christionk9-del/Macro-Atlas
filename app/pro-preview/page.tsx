import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProPreview } from "@/components/ProPreview";
import { previewIsOn } from "@/lib/pro";

export const metadata: Metadata = { title: "Pro preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
/** Where the owner tries Pro before it is on sale. Does not exist until PRO_PREVIEW_CODE is set. */
export default function Page() {
  if (!previewIsOn()) notFound();
  return <ProPreview />;
}
