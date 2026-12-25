import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { HomeFeaturedTools } from "@/components/home-featured-tools";
import { HeroSection } from "@/components/home/hero-section";
import { JsonLd } from "@/components/json-ld";
import {
  breadcrumbSchema,
  softwareApplicationSchema,
} from "@/lib/structured-data";

const workflowSteps: Array<{
  title: string;
  description: string;
}> = [
  {
    title: "Import experience",
    description: "Bring in a public GitHub project and add your contribution.",
  },
  {
    title: "Extract evidence",
    description: "Review source excerpts and the technical skills they document.",
  },
  {
    title: "Match the role",
    description: "Compare your evidence with the target posting.",
  },
  {
    title: "Generate assets",
    description: "Reuse your contribution across your resume, profile and letter.",
  },
  {
    title: "Verify and prepare",
    description: "Check draft claims and practice interview questions tied to sources.",
  },
];

export const metadata: Metadata = {
  title: "SkillMint AI | Evidence-Backed Career Opportunities",
  description:
    "Import GitHub project evidence, compare technical job requirements, and review the evidence behind your resume claims.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "SkillMint AI | Evidence-Backed Career Opportunities",
    description:
      "Turn project evidence into resume claims you can explain and support.",
    url: "/",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "SkillMint AI career tools",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SkillMint AI | Evidence-Backed Career Opportunities",
    description:
      "Turn project evidence into resume claims you can explain and support.",
    images: ["/opengraph-image"],
  },
};

export default function Home() {
  return (
    <>
      <JsonLd
        data={[
          softwareApplicationSchema(),
          breadcrumbSchema([{ name: "Home", path: "/" }]),
        ]}
      />

      <HeroSection />

      <section className="border-b border-[#dce2d8] bg-[#f6f5ed] py-10 sm:py-14">
        <div className="container-shell grid gap-7 md:grid-cols-[.9fr_1.1fr]">
          <div>
            <h2 className="max-w-lg font-serif text-3xl font-normal leading-tight text-[#172f26] sm:text-[2.65rem]">Every strong claim starts with a source.</h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-slate-700">Project files can establish what was built. Your contribution explains what you personally did. SkillMint keeps the two visible throughout your application.</p>
            <Link href="/workspace?demo=1" className="group mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-emerald-900">
              Follow the evidence <ArrowRight size={16} className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden />
            </Link>
          </div>
          <ol className="divide-y divide-[#d2dcd2] border-y border-[#d2dcd2]">
            {workflowSteps.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3 py-3">
                <span aria-hidden className="font-mono text-sm text-emerald-800">0{index + 1}</span>
                <div><h3 className="text-sm font-semibold text-[#172f26]">{step.title}</h3><p className="mt-1 text-sm leading-6 text-slate-700">{step.description}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="surface-band py-10 sm:py-12">
        <div className="container-shell section-reveal">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-emerald-700">
                Featured tools
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-4xl">
                Build the rest of your application.
              </h2>
            </div>
            <Link href="/tools" className="button-secondary group self-start">
              View all tools
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
          <HomeFeaturedTools />
        </div>
      </section>

    </>
  );
}
