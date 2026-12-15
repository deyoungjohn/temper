import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocsArticle } from "@/components/docs/docs-article";
import { ALL_DOC_PAGES, getDocPage } from "@/lib/docs";

export function generateStaticParams() {
  return ALL_DOC_PAGES.filter((p) => p.slug !== "welcome").map((p) => ({
    slug: p.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = getDocPage(slug);
  if (!page) return { title: "Not Found" };
  return {
    title: page.title,
    description: page.subtitle,
  };
}

export default async function DocsSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = getDocPage(slug);
  if (!page) {
    notFound();
  }
  return <DocsArticle page={page} />;
}
