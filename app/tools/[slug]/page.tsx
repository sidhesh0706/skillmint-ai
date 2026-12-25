import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { ComingSoonTool } from "@/components/coming-soon-tool";
import { GenericToolWorkspace } from "@/components/generic-tool-workspace";
import { JsonLd } from "@/components/json-ld";
import { ToolWorkspace } from "@/components/tool-workspace";
import { getToolBySlug, tools } from "@/data/tool-config";
import {
  breadcrumbSchema,
  softwareApplicationSchema,
} from "@/lib/structured-data";

type ToolPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return tools.map((tool) => ({
    slug: tool.slug,
  }));
}

export async function generateMetadata({
  params,
}: ToolPageProps): Promise<Metadata> {
  const { slug } = await params;
  const tool = getToolBySlug(slug);

  if (!tool) {
    return {
      title: "Tool Not Found",
    };
  }

  return {
    title: tool.seo.title,
    description: tool.seo.description,
    alternates: {
      canonical: `/tools/${tool.slug}`,
    },
    openGraph: {
      title: `${tool.seo.title} | SkillMint AI`,
      description: tool.seo.description,
      url: `/tools/${tool.slug}`,
      type: "website",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${tool.seo.title} | SkillMint AI`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${tool.seo.title} | SkillMint AI`,
      description: tool.seo.description,
      images: ["/opengraph-image"],
    },
  };
}

export default async function ToolPage({ params }: ToolPageProps) {
  const { slug } = await params;
  const tool = getToolBySlug(slug);

  if (!tool) {
    notFound();
  }

  if (tool.status === "coming-soon") {
    return (
      <section className="premium-shell relative overflow-hidden py-12 sm:py-16 lg:py-[4.5rem]">
        <div className="container-shell">
          <ComingSoonTool slug={tool.slug} />
        </div>
      </section>
    );
  }

  return (
    <>
      <JsonLd
        data={[
          softwareApplicationSchema(),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Tools", path: "/tools" },
            { name: tool.name, path: `/tools/${tool.slug}` },
          ]),
        ]}
      />
      <header className="career-tool-header">
        <div className="container-shell">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <Link href="/tools">Career tools</Link><ChevronRight size={13} aria-hidden /> <span>{tool.category}</span>
          </nav>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1>{tool.name}</h1>
              <p>{tool.longDescription}</p>
            </div>
            <Link href="/workspace" className="career-tool-evidence">
              Evidence workspace <ArrowUpRight size={15} aria-hidden />
            </Link>
          </div>
        </div>
      </header>
      <section className="workspace-shell career-tool-surface py-5 sm:py-7">
        <div className="container-shell">
          <div>
            {tool.slug === "resume-bullet-generator" ? (
              <ToolWorkspace slug={tool.slug} />
            ) : (
              <GenericToolWorkspace slug={tool.slug} />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
