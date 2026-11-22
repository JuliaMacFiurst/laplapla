import { describe, expect, it } from "vitest";
import { BASE_URL } from "@/lib/config";
import { buildCanonicalUrl, buildLocalizedPublicPath } from "@/lib/i18n/routing";
import { buildRecipeJsonLd, getRecipeStructuredSteps } from "@/lib/recipeStructuredData";
import type { Recipe } from "@/lib/recipes";

const canonicalBase = "https://www.laplapla.com/raccoons/kitchen/australian-anzac-biscuits";

const recipe = {
  id: "recipe-1",
  slug: "australian-anzac-biscuits",
  title: "ANZAC Biscuits",
  asset_set_key: null,
  sticker_set_key: null,
  country_target_id: null,
  description: "A recipe",
  image_url: null,
  country: "Australia",
  ingredients: ["Oats"],
  fact: null,
  raccoon_caption: null,
  cooking_time: null,
  cooking_steps: null,
  raccoon_advice: null,
  serving_instructions: null,
  laplapla_interaction_caption: null,
  hashtags: null,
  publish_date: null,
  exported_image_urls: null,
  layout_json: null,
  gradient_from: null,
  gradient_to: null,
  is_active: true,
  updated_at: null,
  created_at: null,
} satisfies Recipe;

describe("Recipe structured data", () => {
  it.each([
    ["ru", canonicalBase],
    ["en", `https://www.laplapla.com/en/raccoons/kitchen/australian-anzac-biscuits`],
    ["he", `https://www.laplapla.com/he/raccoons/kitchen/australian-anzac-biscuits`],
  ] as const)("matches the SEO canonical URL for %s without duplicate locale prefixes", (lang, expectedCanonicalUrl) => {
    const recipePath = "/raccoons/kitchen/australian-anzac-biscuits";
    const recipeCanonicalUrl = `${BASE_URL}${buildLocalizedPublicPath(recipePath, lang)}`;
    const seoCanonicalUrl = buildCanonicalUrl(BASE_URL, buildLocalizedPublicPath(recipePath, lang), lang);

    expect(recipeCanonicalUrl).toBe(expectedCanonicalUrl);
    expect(seoCanonicalUrl).toBe(recipeCanonicalUrl);
  });

  it.each([
    ["ru", "Шаг 1", "Шаг 2"],
    ["en", "Step 1", "Step 2"],
    ["he", "שלב 1", "שלב 2"],
  ] as const)("uses localized visible-order step labels for %s", (lang, firstName, secondName) => {
    const canonicalUrl = lang === "ru" ? canonicalBase : `https://www.laplapla.com/${lang}/raccoons/kitchen/australian-anzac-biscuits`;
    const steps = getRecipeStructuredSteps([
      { order: 10, text: "First visible instruction" },
      "",
      { order: 1, text: "Second visible instruction" },
    ], lang, canonicalUrl);

    expect(steps).toEqual([
      { id: "step-1", position: 1, name: firstName, text: "First visible instruction", url: `${canonicalUrl}#step-1` },
      { id: "step-2", position: 2, name: secondName, text: "Second visible instruction", url: `${canonicalUrl}#step-2` },
    ]);
  });

  it("keeps JSON-LD step URLs aligned with visible HTML IDs without inventing optional Recipe fields", () => {
    const steps = getRecipeStructuredSteps(["Mix ingredients", { order: 99, text: "Bake" }], "en", canonicalBase);
    const jsonLd = buildRecipeJsonLd({ recipe, canonicalUrl: canonicalBase, seoDescription: recipe.description, lang: "en", steps });

    expect(jsonLd.recipeInstructions).toEqual([
      { "@type": "HowToStep", position: 1, name: "Step 1", text: "Mix ingredients", url: `${canonicalBase}#step-1` },
      { "@type": "HowToStep", position: 2, name: "Step 2", text: "Bake", url: `${canonicalBase}#step-2` },
    ]);
    expect(jsonLd).not.toHaveProperty("aggregateRating");
    expect(jsonLd).not.toHaveProperty("video");
    expect(jsonLd).not.toHaveProperty("nutrition");
    expect(jsonLd).not.toHaveProperty("recipeCategory");
  });
});
