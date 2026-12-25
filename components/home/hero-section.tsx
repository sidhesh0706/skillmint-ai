import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { EvidencePreview } from "@/components/evidence/preview";

export function HeroSection() {
  return (
    <section className="border-b border-slate-200 bg-[#f8f9f7]">
      <div className="container-shell grid items-center gap-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] lg:gap-14">
        <div>
          <h1 className="text-4xl font-semibold leading-[1.09] text-slate-950 sm:text-5xl">
            Turn real experience into <span className="text-emerald-800">evidence-backed career opportunities.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-700">
            Import a GitHub project, see how it matches a role, and check the evidence behind your resume claims.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/workspace" className={buttonStyles()}>
              Import a project <ArrowRight className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden />
            </Link>
            <Link href="/workspace?demo=1" className={buttonStyles({ variant: "secondary" })}>Try recruiter demo</Link>
          </div>
          <p className="mt-4 text-sm text-slate-600">Free to use. No account required.</p>
        </div>
        <EvidencePreview />
      </div>
    </section>
  );
}
