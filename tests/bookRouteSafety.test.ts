import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { from: mocks.from },
}));

import { findBookBySlug } from "@/lib/books";
import { buildBookHref, buildBookModeHref, getBookPathSlug } from "@/lib/books/shared";
import type { Book, ExplanationMode } from "@/types/types";

const bookId = "9e3b1a5e-757d-4f45-b9d6-0b8f4a7992d7";

const book: Book = {
  id: bookId,
  slug: "existing-book",
  title: "Existing book",
};

const mode: ExplanationMode = { id: 1, slug: "plot" };

const singleResult = (result: unknown) => ({
  select: vi.fn(() => ({
    eq: vi.fn(() => ({
      maybeSingle: vi.fn().mockResolvedValue(result),
    })),
  })),
});

describe("book route safety", () => {
  beforeEach(() => {
    mocks.from.mockReset();
  });

  it.each(["null", "undefined", "", "   ", "%", "%ZZ", "%E0%A4%A"])("treats %j as a missing route and does not query Supabase", async (slug) => {
    await expect(findBookBySlug(slug)).resolves.toBeNull();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("keeps human-readable slugs working without querying the UUID column", async () => {
    mocks.from.mockReturnValue(singleResult({ data: book, error: null }));

    await expect(findBookBySlug("existing-book")).resolves.toMatchObject({ id: book.id });
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });

  it("queries books.id only for valid UUIDs", async () => {
    mocks.from
      .mockReturnValueOnce(singleResult({ data: null, error: null }))
      .mockReturnValueOnce(singleResult({ data: book, error: null }));

    await expect(findBookBySlug(bookId)).resolves.toMatchObject({ slug: "existing-book" });
    expect(mocks.from).toHaveBeenCalledTimes(2);
  });

  it("does not turn a Supabase slug error into a 404", async () => {
    const databaseError = { message: "database unavailable", code: "08006" };
    mocks.from.mockReturnValue(singleResult({ data: null, error: databaseError }));

    await expect(findBookBySlug("existing-book")).rejects.toBe(databaseError);
  });

  it("does not build a book URL from null or undefined identifiers", () => {
    const missingIdBook = { id: null, slug: null, title: "Broken" } as unknown as Book;
    const undefinedIdBook = { id: undefined, slug: undefined, title: "Broken" } as unknown as Book;

    expect(getBookPathSlug(missingIdBook)).toBe("");
    expect(buildBookHref(missingIdBook)).toBeNull();
    expect(buildBookHref(undefinedIdBook)).toBeNull();
    expect(buildBookModeHref(missingIdBook, mode)).toBeNull();
    expect(buildBookHref(book)).toBe("/books/existing-book");
  });

  it("falls back to a valid ID when the slug is a sentinel or malformed URI encoding", () => {
    const invalidSlugBook = { id: bookId, slug: "null", title: "Broken slug" } as unknown as Book;
    const malformedSlugBook = { id: bookId, slug: "%E0%A4%A", title: "Malformed slug" } as unknown as Book;

    expect(getBookPathSlug(invalidSlugBook)).toBe(bookId);
    expect(buildBookHref(invalidSlugBook)).toBe(`/books/${bookId}`);
    expect(getBookPathSlug(malformedSlugBook)).toBe(bookId);
    expect(buildBookHref(malformedSlugBook)).toBe(`/books/${bookId}`);
  });

  it("preserves correctly encoded Unicode slugs", () => {
    const unicodeBook = { id: bookId, slug: "%D0%A1%D0%BE%D0%B1%D0%B0%D1%87%D1%8C%D0%B5%20%D1%81%D0%B5%D1%80%D0%B4%D1%86%D0%B5", title: "Unicode" } as Book;

    expect(getBookPathSlug(unicodeBook)).toBe("собачье-сердце");
  });
});
