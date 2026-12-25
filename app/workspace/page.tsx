import type { Metadata } from "next";
import { EvidenceWorkspace } from "@/components/evidence/workspace";

export const metadata: Metadata = {
  title: "Career Evidence Workspace",
  description: "Import public GitHub evidence, compare job requirements and inspect the support for resume claims.",
  alternates: { canonical: "/workspace" },
};

export default function WorkspacePage() {
  return <EvidenceWorkspace />;
}
