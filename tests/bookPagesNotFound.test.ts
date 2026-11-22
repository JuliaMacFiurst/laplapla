import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/books", () => ({
  findBookBySlug: vi.fn().mockResolvedValue(null),
  loadExplanationModes: vi.fn().mockResolvedValue([]),
  translateBooksForLang: vi.fn(),
}));

import { getServerSideProps as getBookPageProps } from "@/pages/books/[slug]";
import { getServerSideProps as getBookModePageProps } from "@/pages/books/[slug]/[mode]";

describe("book page SSR routes", () => {
  it.each(["null", "undefined"])("returns 404 for /books/%s", async (slug) => {
    await expect(getBookPageProps({ params: { slug }, locale: "en", query: {} } as never))
      .resolves.toEqual({ notFound: true });
  });

  it("returns 404 for /he/books/null/plot", async () => {
    await expect(getBookModePageProps({ params: { slug: "null", mode: "plot" }, locale: "he", query: {} } as never))
      .resolves.toEqual({ notFound: true });
  });
});
