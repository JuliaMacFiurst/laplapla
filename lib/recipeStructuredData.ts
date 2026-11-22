import type { Lang } from "@/i18n";
import { BASE_URL } from "@/lib/config";
import type { Recipe, RecipeStep } from "@/lib/recipes";

type RecipeStepInput = RecipeStep | string;

export type RecipeStructuredStep = {
  id: string;
  position: number;
  name: string;
  text: string;
  url: string;
};

const STEP_LABELS: Record<Lang, (position: number) => string> = {
  ru: (position) => `Шаг ${position}`,
  en: (position) => `Step ${position}`,
  he: (position) => `שלב ${position}`,
};

export function getRecipeStepText(step: RecipeStepInput) {
  return typeof step === "string" ? step : step.text || "";
}

export function getRecipeStructuredSteps(
  cookingSteps: RecipeStepInput[] | null | undefined,
  lang: Lang,
  canonicalUrl: string,
): RecipeStructuredStep[] {
  return (cookingSteps || [])
    .filter((step) => getRecipeStepText(step).trim())
    .map((step, index) => {
      const position = index + 1;
      const id = `step-${position}`;

      return {
        id,
        position,
        name: STEP_LABELS[lang](position),
        text: getRecipeStepText(step),
        url: `${canonicalUrl}#${id}`,
      };
    });
}

function getIsoDuration(value: string | null) {
  if (!value) {
    return undefined;
  }

  const minutes = value.match(/(\d+)\s*(?:мин|minutes?|דק)/i)?.[1];
  return minutes ? `PT${minutes}M` : undefined;
}

export function buildRecipeJsonLd({
  recipe,
  canonicalUrl,
  seoDescription,
  lang,
  steps,
}: {
  recipe: Recipe;
  canonicalUrl: string;
  seoDescription: string;
  lang: Lang;
  steps: RecipeStructuredStep[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    "@id": `${canonicalUrl}#recipe`,
    mainEntityOfPage: canonicalUrl,
    url: canonicalUrl,
    name: recipe.title,
    description: seoDescription,
    image: recipe.image_url ? [recipe.image_url] : undefined,
    author: {
      "@type": "Organization",
      name: "LapLapLa",
      url: BASE_URL,
    },
    datePublished: recipe.publish_date || undefined,
    keywords: recipe.hashtags?.map((tag) => tag.replace(/^#/, "")).join(", ") || undefined,
    inLanguage: lang,
    recipeCuisine: recipe.country || undefined,
    totalTime: getIsoDuration(recipe.cooking_time),
    recipeIngredient: recipe.ingredients || undefined,
    recipeInstructions: steps.map(({ position, name, text, url }) => ({
      "@type": "HowToStep",
      position,
      name,
      text,
      url,
    })),
  };
}
