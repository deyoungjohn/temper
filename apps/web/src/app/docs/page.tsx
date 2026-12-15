import { redirect } from "next/navigation";
import { DocsArticle } from "@/components/docs/docs-article";
import { getDocHref, getDocPage, resolveLegacyTabSlug } from "@/lib/docs";

export default async function DocsIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const legacySlug = resolveLegacyTabSlug(tab);
  if (legacySlug) {
    redirect(getDocHref(legacySlug));
  }

  const page = getDocPage("welcome")!;
  return <DocsArticle page={page} />;
}
