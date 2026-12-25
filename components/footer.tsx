import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { seoLandingPages } from "@/data/seo-landing-pages";

const featuredResourceSlugs = [
  "resume-bullets-for-freshers",
  "software-engineer-resume-bullets",
  "data-analyst-resume-bullets",
  "resume-bullet-generator-for-students",
  "ats-resume-bullet-checker",
  "resume-achievement-rewriter",
];

const featuredResources = featuredResourceSlugs
  .map((slug) => seoLandingPages.find((page) => page.slug === slug))
  .filter((page): page is (typeof seoLandingPages)[number] => Boolean(page));

export function Footer() {
  return (
    <footer className="border-t border-[#325246] bg-[#18342b] text-white">
      <div className="container-shell py-8 sm:py-10">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_2.1fr] lg:items-start">
          <div className="max-w-md">
            <Link href="/" className="flex items-center gap-3 font-semibold">
              <BrandMark />
              <span>SkillMint AI</span>
            </Link>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              Turn project evidence into career claims you can explain and support.
            </p>
            <Link
              href="/workspace"
              className="mt-5 inline-flex min-h-10 items-center justify-center rounded-md bg-[#e1f4e5] px-4 py-2 text-sm font-semibold text-[#18342b] hover:bg-white"
            >
              Open evidence workspace
            </Link>
          </div>

          <div className="grid gap-8 text-sm text-slate-300 sm:grid-cols-3 lg:gap-10">
            <div>
              <p className="font-semibold uppercase tracking-wide text-white">
                SkillMint
              </p>
              <div className="mt-4 grid gap-2.5">
                <Link href="/" className="transition hover:text-emerald-200">
                  Home
                </Link>
                <Link
                  href="/tools"
                  className="transition hover:text-emerald-200"
                >
                  Tools
                </Link>
                <Link
                  href="/tools/resume-roast"
                  className="transition hover:text-emerald-200"
                >
                  Resume Roast
                </Link>
                <Link
                  href="/tools/job-description-match"
                  className="transition hover:text-emerald-200"
                >
                  JD Match
                </Link>
                <Link
                  href="/tools/resume-bullet-generator"
                  className="transition hover:text-emerald-200"
                >
                  Resume Generator
                </Link>
                <Link
                  href="/resources"
                  className="transition hover:text-emerald-200"
                >
                  Resources
                </Link>
              </div>
            </div>

            <div>
              <p className="font-semibold uppercase tracking-wide text-white">
                Resources
              </p>
              <div className="mt-4 grid max-w-xs gap-2.5">
                <Link
                  href="/resources"
                  className="transition hover:text-emerald-200"
                >
                  All resources
                </Link>
                {featuredResources.map((page) => (
                  <Link
                    key={page.slug}
                    href={`/${page.slug}`}
                    className="line-clamp-2 transition hover:text-emerald-200"
                  >
                    {page.title
                      .replace(" (2026 Guide)", "")
                      .replace(" (2026 Examples)", "")}
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <p className="font-semibold uppercase tracking-wide text-white">
                Company
              </p>
              <div className="mt-4 grid gap-2.5">
                <Link
                  href="/about"
                  className="transition hover:text-emerald-200"
                >
                  About
                </Link>
                <Link
                  href="/privacy"
                  className="transition hover:text-emerald-200"
                >
                  Privacy
                </Link>
                <Link
                  href="/terms"
                  className="transition hover:text-emerald-200"
                >
                  Terms
                </Link>
                <Link
                  href="/contact"
                  className="transition hover:text-emerald-200"
                >
                  Contact
                </Link>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-8 border-t border-[#547264] pt-5 text-sm text-[#d1e2d7]">
          &copy; 2026 SkillMint AI
        </div>
      </div>
    </footer>
  );
}
