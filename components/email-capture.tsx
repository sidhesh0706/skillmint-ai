import Link from "next/link";

type EmailCaptureProps = {
  compact?: boolean;
  location?: string;
  leadMagnet?: string;
};

export function EmailCapture({ compact = false }: EmailCaptureProps) {
  return (
    <div className={compact ? "border-t border-slate-200 pt-4 text-sm" : "container-shell py-6 text-sm"}>
      <Link href="/resources" className="font-semibold text-emerald-800 underline underline-offset-4">
        Explore resume examples and writing guides
      </Link>
    </div>
  );
}
