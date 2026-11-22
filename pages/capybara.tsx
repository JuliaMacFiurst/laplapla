import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import BookFeed from "@/components/BookFeed";
import MultiSelectFilterPanel from "@/components/MultiSelectFilterPanel";
import SEO from "@/components/SEO";
import AdSlot from "@/components/ads/AdSlot";
import { useBook } from "@/hooks/useBook";
import { useResponsiveViewport } from "@/hooks/useResponsiveViewport";
import type { AgeCategoryOption, BookGenreOption } from "@/lib/books/filters";
import { buildBookHref, buildBookModeHref, findExplanationModeBySegment, getBookPathSlug, getExplanationModeSegment } from "@/lib/books/shared";
import { groupBookGenres } from "@/lib/books/filters";
import type { Book } from "@/types/types";
import { dictionaries, type Lang } from "@/i18n";
import { buildLocalizedAsPath, buildLocalizedHref, buildLocalizedQuery, getCurrentLang } from "@/lib/i18n/routing";
import { buildStudioSlidesFromCapybaraSlides } from "@/lib/capybaraStudioSlides";
import { LapLapLaSpinner } from "@/components/LoadingSpinner";

export default function CapybaraPage({ lang }: { lang: Lang }) {
  const router = useRouter();
  const currentLang = getCurrentLang(router) || lang;
  const responsiveViewport = useResponsiveViewport();
  const usesTouchBookLayout = responsiveViewport.deviceClass !== "desktop";
  const dict = dictionaries[currentLang] || dictionaries.ru;
  const t = dict.capybaras.capybaraPage;
  const seo = dict.seo.capybaras.index;
  const seoPath = router.asPath.split("#")[0]?.split("?")[0] || "/capybara";
  const {
    currentBook,
    slides,
    tests,
    explanationModes,
    selectedModeId,
    currentSlideIndex,
    showQuiz,
    loading,
    error,
    loadRandomBook,
    loadBook,
    loadPreviousBook,
    retryCurrentBook,
    loadExplanation,
    hasPreviousBook,
    preloadNextSlideMedia,
    buildStudioSlides,
    refreshSlideMedia,
    setCurrentBookSlideIndex,
    toggleCurrentBookQuiz,
    closeCurrentBookQuiz,
    mediaCache,
  } = useBook(t, currentLang, {
    disableInitialRandom: true,
  });
  const [mode, setMode] = useState<"slideshow" | "search">("slideshow");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [searchResults, setSearchResults] = useState<Book[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [ageCategories, setAgeCategories] = useState<AgeCategoryOption[]>([]);
  const [genreOptions, setGenreOptions] = useState<BookGenreOption[]>([]);
  const [selectedAgeCategories, setSelectedAgeCategories] = useState<string[]>([]);
  const [selectedGenreIds, setSelectedGenreIds] = useState<string[]>([]);
  const [refreshingSlideIndex, setRefreshingSlideIndex] = useState<number | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const searchRequestRef = useRef(0);
  const searchControllerRef = useRef<AbortController | null>(null);
  const lastSyncedPathRef = useRef<string | null>(null);
  const searchOverlayRef = useRef<HTMLDivElement | null>(null);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const previousLangRef = useRef(currentLang);
  const didResolveRouteBookRef = useRef(false);

  useEffect(() => {
    if (
      responsiveViewport.width === 0 ||
      usesTouchBookLayout ||
      currentBook ||
      loading ||
      mode !== "slideshow" ||
      router.query.book
    ) {
      return;
    }

    void loadRandomBook();
  }, [
    currentBook,
    loadRandomBook,
    loading,
    mode,
    responsiveViewport.width,
    router.query.book,
    usesTouchBookLayout,
  ]);

  const abortSearchPipeline = useCallback(() => {
    searchControllerRef.current?.abort();
    searchControllerRef.current = null;
  }, []);

  const resetSearchState = useCallback(() => {
    searchRequestRef.current += 1;
    abortSearchPipeline();
    setSearchResults(null);
    setSearchLoading(false);
    setSearchMessage(null);
  }, [abortSearchPipeline]);

  useEffect(() => {
    if (responsiveViewport.width === 0 || (usesTouchBookLayout && !isSearchOpen)) {
      return;
    }

    let active = true;

    const loadBookFilters = async () => {
      try {
        const response = await fetch(`/api/books/filters?lang=${encodeURIComponent(currentLang)}`);
        if (!response.ok) {
          throw new Error("Failed to load book filters");
        }

        const data = await response.json() as {
          ageCategories?: AgeCategoryOption[];
          genres?: BookGenreOption[];
        };

        if (!active) {
          return;
        }

        setAgeCategories(Array.isArray(data.ageCategories) ? data.ageCategories : []);
        setGenreOptions(Array.isArray(data.genres) ? data.genres : []);
      } catch (error) {
        console.error("[BOOK] failed to load search filters:", error);
        if (!active) {
          return;
        }

        setAgeCategories([]);
        setGenreOptions([]);
      }
    };

    void loadBookFilters();

    return () => {
      active = false;
    };
  }, [currentLang, isSearchOpen, responsiveViewport.width, usesTouchBookLayout]);

  const buildSearchUrl = useCallback((query: string) => {
    const searchParams = new URLSearchParams();
    if (query) {
      searchParams.set("q", query);
    }
    searchParams.set("lang", currentLang);
    if (selectedAgeCategories.length > 0) {
      searchParams.set("age_categories", selectedAgeCategories.join(","));
    }
    if (selectedGenreIds.length > 0) {
      searchParams.set("genre_ids", selectedGenreIds.join(","));
    }

    return `/api/books/search?${searchParams.toString()}`;
  }, [currentLang, selectedAgeCategories, selectedGenreIds]);

  const toggleAgeCategory = useCallback((value: string) => {
    setSelectedAgeCategories((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }, []);

  const toggleGenreId = useCallback((value: string) => {
    setSelectedGenreIds((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }, []);

  const clearSearchFilters = useCallback(() => {
    setSelectedAgeCategories([]);
    setSelectedGenreIds([]);
  }, []);

  const handleSearch = useCallback(async () => {
    const nextQuery = inputValue.trim();

    if (!nextQuery && selectedAgeCategories.length === 0 && selectedGenreIds.length === 0) {
      resetSearchState();
      return;
    }

    setMode("search");
    closeCurrentBookQuiz();
    setSearchMessage(null);
    setSearchResults(null);
    const requestId = ++searchRequestRef.current;
    abortSearchPipeline();
    const searchController = new AbortController();
    searchControllerRef.current = searchController;
    setSearchLoading(true);

    try {
      const response = await fetch(buildSearchUrl(nextQuery), {
        signal: searchController.signal,
      });
      if (!response.ok) {
        throw new Error(t.search.searchError);
      }

      const results = (await response.json()) as Book[];
      if (requestId !== searchRequestRef.current) {
        return;
      }

      setSearchResults(results);
      setSearchMessage(results.length === 0 ? t.search.noResults : null);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }

      if (requestId !== searchRequestRef.current) {
        return;
      }

      setSearchResults([]);
      setSearchMessage(t.search.searchError);
    } finally {
      if (searchControllerRef.current === searchController) {
        searchControllerRef.current = null;
      }

      if (requestId === searchRequestRef.current) {
        setSearchLoading(false);
      }
    }
  }, [
    abortSearchPipeline,
    buildSearchUrl,
    closeCurrentBookQuiz,
    inputValue,
    resetSearchState,
    selectedAgeCategories.length,
    selectedGenreIds.length,
    t.search.noResults,
    t.search.searchError,
  ]);

  useEffect(() => () => abortSearchPipeline(), [abortSearchPipeline]);

  useEffect(() => {
    if (!router.isReady || didResolveRouteBookRef.current) {
      return;
    }

    const routeBook = Array.isArray(router.query.book) ? router.query.book[0] : router.query.book;
    const routeMode = Array.isArray(router.query.mode) ? router.query.mode[0] : router.query.mode;
    if (!routeBook) {
      didResolveRouteBookRef.current = true;
      return;
    }

    if (routeMode && explanationModes.length === 0) {
      return;
    }

    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch(`/api/books/search?q=${encodeURIComponent(String(routeBook))}&lang=${currentLang}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(t.search.searchError);
        }

        const results = (await response.json()) as Book[];
        const matchedBook = results.find((candidate) => getBookPathSlug(candidate) === String(routeBook)) || results[0];

        if (!matchedBook) {
          didResolveRouteBookRef.current = true;
          return;
        }

        const matchedMode = routeMode
          ? findExplanationModeBySegment(explanationModes, String(routeMode))
          : null;

        await loadBook(matchedBook, matchedMode?.id ?? null, {
          pushHistory: false,
          signal: controller.signal,
          forceReload: true,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        console.error("[BOOK] failed to resolve book from route:", error);
      } finally {
        didResolveRouteBookRef.current = true;
      }
    })();

    return () => controller.abort();
  }, [currentLang, explanationModes, loadBook, router.isReady, router.query.book, router.query.mode, t.search.searchError]);

  useEffect(() => {
    if (previousLangRef.current === currentLang) {
      return;
    }

    previousLangRef.current = currentLang;

    if (!currentBook) {
      return;
    }

    const controller = new AbortController();

    void (async () => {
      try {
        closeCurrentBookQuiz();
        const response = await fetch(`/api/books/item?book_id=${encodeURIComponent(String(currentBook.id))}&lang=${currentLang}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(t.errors.bookLoad);
        }

        const translatedBook = (await response.json()) as Book;
        await loadBook(translatedBook, selectedModeId, {
          pushHistory: false,
          signal: controller.signal,
          forceReload: true,
          preserveMediaCache: true,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        console.error("[BOOK] failed to reload current book on lang change:", error);
      }
    })();

    return () => controller.abort();
  }, [closeCurrentBookQuiz, currentBook, currentLang, loadBook, selectedModeId, t.errors.bookLoad]);

  const syncBookRoute = useCallback((book: Book | null, modeId: string | number | null) => {
    if (!book) {
      return;
    }

    const bookPath = buildBookHref(book);
    if (!bookPath) {
      return;
    }

    const nextMode = explanationModes.find((candidate) => String(candidate.id) === String(modeId));
    const nextMaskedPath = nextMode ? buildBookModeHref(book, nextMode) : bookPath;
    if (!nextMaskedPath) {
      return;
    }
    const localizedMaskedPath = buildLocalizedHref(nextMaskedPath, currentLang);

    if (
      typeof window !== "undefined" &&
      (window.location.pathname + window.location.search === localizedMaskedPath ||
        lastSyncedPathRef.current === localizedMaskedPath)
    ) {
      return;
    }

    lastSyncedPathRef.current = localizedMaskedPath;
    void router.push(
      {
        pathname: router.pathname,
        query: buildLocalizedQuery(currentLang),
      },
      localizedMaskedPath,
      {
        shallow: true,
        scroll: false,
        locale: currentLang,
      },
    );
  }, [currentLang, explanationModes, router]);

  useEffect(() => {
    if (mode === "search") {
      return;
    }

    syncBookRoute(currentBook, selectedModeId);
  }, [currentBook, mode, selectedModeId, syncBookRoute]);

  useEffect(() => {
    if (!isSearchOpen && !isSettingsOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (isSearchOpen && !searchOverlayRef.current?.contains(target)) {
        setIsSearchOpen(false);
      }

      if (isSettingsOpen && !settingsMenuRef.current?.contains(target)) {
        setIsSettingsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsSearchOpen(false);
        setIsSettingsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSearchOpen, isSettingsOpen]);

  const handleModeSelect = async (modeId: string | number) => {
    if (!currentBook) {
      return;
    }

    closeCurrentBookQuiz();
    await loadExplanation(currentBook.id, modeId);
  };

  const handleRandomBook = async () => {
    closeCurrentBookQuiz();
    await loadRandomBook();
  };

  const handleFindNewImage = useCallback(async (
    slideIndex: number,
    context: { bookTitle: string; modeLabel?: string },
  ) => {
    setRefreshingSlideIndex(slideIndex);
    try {
      await refreshSlideMedia(slideIndex, context);
    } finally {
      setRefreshingSlideIndex((current) => (current === slideIndex ? null : current));
    }
  }, [refreshSlideMedia]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSearchOpen(false);
    void handleSearch();
  };

  const handleClearSearch = () => {
    setInputValue("");
    setMode("slideshow");
    resetSearchState();
  };

  const renderSearchFilters = () => (
    <MultiSelectFilterPanel
      title={t.search.filtersTitle}
      clearLabel={t.search.clearFilters}
      onClear={clearSearchFilters}
      className="book-search-filter-panel"
      groups={[
        {
          id: "book-age",
          label: t.search.age,
          options: ageCategories.map((category) => ({
            value: category.value,
            label: category.label,
          })),
          selectedValues: selectedAgeCategories,
          onToggle: toggleAgeCategory,
        },
        ...groupBookGenres(genreOptions).map((group) => ({
          id: `book-genre-${group.key}`,
          label: `${t.search.genre} · ${group.label}`,
          options: group.options,
          selectedValues: selectedGenreIds,
          onToggle: toggleGenreId,
        })),
      ]}
    />
  );

  const handleExitSearch = () => {
    setMode("slideshow");
    resetSearchState();
  };

  const handleOpenSearchBook = async (book: Book) => {
    closeCurrentBookQuiz();
    if (usesTouchBookLayout) {
      setIsSearchOpen(false);
      setMode("slideshow");
      setSearchResults(null);
      setSearchMessage(null);
      setInputValue("");
      const href = buildBookHref(book);
      if (href) {
        await router.push(buildLocalizedHref(href, currentLang), undefined, { locale: currentLang });
      }
      return;
    }

    setMode("slideshow");
    setSearchResults(null);
    setSearchMessage(null);
    await loadBook(book, undefined, { pushHistory: false });
  };

  const handlePreviousBook = () => {
    closeCurrentBookQuiz();
    loadPreviousBook();
  };

  const handleExplainMeaning = async () => {
    closeCurrentBookQuiz();
    const nextQuery = new URLSearchParams();
    nextQuery.set("lang", currentLang);
    if (currentBook) {
      nextQuery.set("book", getBookPathSlug(currentBook));
      const selectedMode = explanationModes.find((item) => String(item.id) === String(selectedModeId));
      if (selectedMode) {
        nextQuery.set("mode", getExplanationModeSegment(selectedMode));
      }
    }

    window.location.assign(`/caps/stories/create?${nextQuery.toString()}`);
  };

  const handleCreateVideo = async (
    bookOverride?: Book,
    slidesOverride?: typeof slides,
    mediaCacheOverride?: typeof mediaCache,
  ) => {
    const studioSlides = bookOverride && slidesOverride
      ? buildStudioSlidesFromCapybaraSlides(slidesOverride, mediaCacheOverride, {
          title: bookOverride.title,
          author: bookOverride.author,
          year: bookOverride.year,
          ageGroup: bookOverride.age_group,
        })
      : await buildStudioSlides();

    sessionStorage.setItem("catsSlides", JSON.stringify(studioSlides));
    const targetBook = bookOverride || currentBook;
    const selectedMode = explanationModes.find((item) => String(item.id) === String(selectedModeId));
    const studioQuery: Record<string, string> = {
      source: "capybara",
    };

    if (targetBook) {
      studioQuery.book = getBookPathSlug(targetBook);
    }

    if (selectedMode) {
      studioQuery.mode = getExplanationModeSegment(selectedMode);
    }

    window.location.assign(buildLocalizedHref(`/studio?type=cats&${new URLSearchParams({
      lang: currentLang,
      ...studioQuery,
    }).toString()}`, currentLang));
  };

  const handlePreloadNextSlide = useCallback((slideIndex: number) => {
    void preloadNextSlideMedia(slideIndex);
  }, [preloadNextSlideMedia]);

  const handleSwitchLanguage = useCallback(async (nextLang: Lang) => {
    setIsSettingsOpen(false);
    setIsSearchOpen(false);
    await router.replace(
      {
        pathname: router.pathname,
        query: buildLocalizedQuery(nextLang),
      },
      buildLocalizedAsPath(router.asPath, nextLang),
      { locale: nextLang },
    );

    if (typeof window !== "undefined") {
      window.location.reload();
    }
  }, [router]);

  const shouldHideHeaderCopyOnMobile = usesTouchBookLayout && !loading && Boolean(currentBook);

  return (
    <>
      <SEO title={seo.title} description={seo.description} path={seoPath} />
      <div className="capybara-page-container">
      <header className="capybara-page-header">
        <div className={shouldHideHeaderCopyOnMobile ? "capybara-page-header-copy capybara-page-header-copy-mobile-hidden" : "capybara-page-header-copy"}>
          <h1 className="page-title">{t.title}</h1>
          <p className="page-subtitle">{t.subtitle}</p>
        </div>
        {usesTouchBookLayout ? (
          <div className="capybara-mobile-topbar">
            <button
              type="button"
              className="capybara-mobile-topbar-button capybara-mobile-topbar-close"
              onClick={() => void router.push({ pathname: "/", query: buildLocalizedQuery(currentLang) }, undefined, { locale: currentLang })}
              aria-label="Close"
            >
              <span aria-hidden="true">×</span>
            </button>
            <button
              type="button"
              className="capybara-mobile-topbar-button capybara-mobile-topbar-search"
              onClick={() => setIsSearchOpen(true)}
              aria-label={t.search.placeholder}
            >
              <span className="search-toggle-button-icon" aria-hidden="true">⌕</span>
            </button>
            <div ref={settingsMenuRef} className="capybara-mobile-settings">
              <button
                type="button"
                className="capybara-mobile-topbar-button capybara-mobile-topbar-settings"
                onClick={() => setIsSettingsOpen((current) => !current)}
                aria-label="Settings"
              >
                <span aria-hidden="true">•••</span>
              </button>
              {isSettingsOpen ? (
                <div className="capybara-mobile-settings-menu">
                  {(["ru", "en", "he"] as Lang[]).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`capybara-mobile-settings-item ${item === currentLang ? "capybara-mobile-settings-item-active" : ""}`}
                      onClick={() => void handleSwitchLanguage(item)}
                    >
                      {item.toUpperCase()}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="search-toggle-button"
            onClick={() => setIsSearchOpen(true)}
            aria-label={t.search.placeholder}
          >
            <span className="search-toggle-button-icon" aria-hidden="true">⌕</span>
          </button>
        )}
        {!usesTouchBookLayout ? (
          <form className="search-form" onSubmit={handleSearchSubmit}>
            <div className="search-input-wrapper">
              <input
                type="text"
                className="search-input"
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                placeholder={t.search.placeholder}
                aria-label={t.search.placeholder}
              />
              {inputValue ? (
                <button
                  type="button"
                  className="search-clear-button"
                  onClick={handleClearSearch}
                  aria-label={t.search.clear}
                >
                  <span aria-hidden="true">×</span>
                </button>
              ) : null}
              <button type="submit" className="search-button" disabled={searchLoading}>
                {t.search.button}
              </button>
            </div>
          </form>
        ) : null}
        {!usesTouchBookLayout ? renderSearchFilters() : null}
      </header>

      {isSearchOpen ? (
        <div className="search-overlay">
          <div ref={searchOverlayRef} className="search-overlay-panel">
            <div className="search-overlay-card">
              <form className="search-form-expanded" onSubmit={handleSearchSubmit}>
                <input
                  type="text"
                  className="search-input search-input-expanded"
                  value={inputValue}
                  onChange={(event) => setInputValue(event.target.value)}
                  placeholder={t.search.placeholder}
                  aria-label={t.search.placeholder}
                  autoFocus
                />
                {inputValue ? (
                  <button
                    type="button"
                    className="search-clear-button"
                    onClick={handleClearSearch}
                    aria-label={t.search.clear}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                ) : null}
                <button type="submit" className="search-button" disabled={searchLoading}>
                  {t.search.button}
                </button>
              </form>
              {renderSearchFilters()}
            </div>
          </div>
        </div>
      ) : null}

      <main className="capybara-page-main capybara-feed-main">
        {mode === "search" ? (
          <section className="search-results-panel">
            <button type="button" className="search-exit-button" onClick={handleExitSearch}>
              {t.search.backToFeed}
            </button>

            {searchLoading ? (
              <div className="loading-spinner-container laplapla-loading-stack" role="status" aria-live="polite">
                <LapLapLaSpinner size="sm" decorative />
                <div className="search-results-status">{t.search.title}</div>
              </div>
            ) : null}

            {!searchLoading && searchMessage ? (
              <div className="error-message-container">
                <p className="search-results-status">{searchMessage}</p>
              </div>
            ) : null}

            {!searchLoading && !searchMessage && searchResults?.length ? (
              <div className="search-results-list">
                {searchResults.map((book) => (
                  <button
                    key={String(book.id)}
                    type="button"
                    className="search-result-card"
                    onClick={() => void handleOpenSearchBook(book)}
                  >
                    <h2 className="book-card-title">{book.title}</h2>
                    {book.author ? <p className="book-card-author">{String(book.author)}</p> : null}
                    {(book.year || book.age_group) ? (
                      <p className="book-card-meta">
                        {[book.year, book.age_group].filter(Boolean).map(String).join(" • ")}
                      </p>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
          </section>
        ) : (
          <BookFeed
            lang={currentLang}
            book={currentBook}
            slides={slides}
            tests={tests}
            modes={explanationModes}
            selectedModeId={selectedModeId}
            loading={loading}
            error={error}
            errorTitle={t.loadingErrorTitle}
            currentSlideIndex={currentSlideIndex}
            showTests={showQuiz}
            hasPreviousBook={hasPreviousBook}
            hasNextBook
            showRandomBookAction
            onPreviousBook={handlePreviousBook}
            onNextBook={handleRandomBook}
            onExplainMeaning={handleExplainMeaning}
            onTakeTest={toggleCurrentBookQuiz}
            onCreateVideo={handleCreateVideo}
            onModeSelect={handleModeSelect}
            onSlideIndexChange={setCurrentBookSlideIndex}
            onFindNewImage={handleFindNewImage}
            isFindingNewImage={refreshingSlideIndex === currentSlideIndex}
            mediaCache={mediaCache}
            onPreloadNextSlide={handlePreloadNextSlide}
            onRetrySlides={retryCurrentBook}
            t={t}
          />
        )}
        <AdSlot placement="capybara-library-bottom" />
      </main>
      </div>
    </>
  );
}
