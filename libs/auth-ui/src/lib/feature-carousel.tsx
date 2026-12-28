import { useCallback, useEffect, useState } from 'react';
import { useLanguage, useTranslation } from '@clm/language';
import type { AuthFeatureSlide } from './auth-branding.js';
import { normalizeSlideIndex } from './carousel-index.js';
import { FeatureIcon } from './feature-icons.js';

const AUTO_ADVANCE_MS = 5000;

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
    >
      <path
        d="M6 3l5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface FeatureCarouselProps {
  slides: readonly AuthFeatureSlide[];
  accentClass: string;
  /** Photo-panel mode: dash indicators only, no chevrons / icons. */
  minimal?: boolean;
}

export function FeatureCarousel({
  slides,
  accentClass,
  minimal = false,
}: FeatureCarouselProps) {
  const { t } = useTranslation();
  const { direction } = useLanguage();
  const [active, setActive] = useState(0);
  const count = slides.length;

  const goTo = useCallback(
    (index: number) => setActive(normalizeSlideIndex(index, count)),
    [count],
  );

  useEffect(() => {
    const id = window.setInterval(() => goTo(active + 1), AUTO_ADVANCE_MS);
    return () => window.clearInterval(id);
  }, [active, goTo]);

  const slideOffset = direction === 'rtl' ? active * 100 : -(active * 100);

  return (
    <div className="relative mt-auto w-full max-w-lg">
      <div
        className="overflow-hidden"
        aria-live="polite"
        aria-roledescription="carousel"
        aria-label={t('auth:featureCarousel')}
      >
        <div
          className="flex transition-transform duration-500 ease-in-out motion-reduce:transition-none"
          style={{ transform: `translateX(${slideOffset}%)` }}
        >
          {slides.map((slide) => (
            <article
              key={slide.titleKey}
              className="w-full shrink-0 px-1"
              aria-hidden={slides[active] !== slide}
            >
              {!minimal ? (
                <div className="mb-4">
                  <FeatureIcon icon={slide.icon} />
                </div>
              ) : null}
              <h2
                className={
                  minimal
                    ? 'text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl'
                    : `text-xl font-semibold ${accentClass}`
                }
              >
                {t(slide.titleKey)}
              </h2>
              {!minimal ? (
                <p className="mt-2 text-sm leading-relaxed text-white/80">
                  {t(slide.descriptionKey)}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      </div>

      <div
        className={
          minimal
            ? 'mt-6 flex items-center gap-2'
            : 'mt-8 flex items-center justify-between gap-4'
        }
      >
        <div
          className="flex gap-2"
          role="tablist"
          aria-label={t('auth:slideNav')}
        >
          {slides.map((slide, i) => (
            <button
              key={slide.titleKey}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={t('auth:goToSlide', { number: i + 1 })}
              className={
                minimal
                  ? `h-0.5 rounded-full transition-all duration-300 ${
                      i === active
                        ? 'w-8 bg-white'
                        : 'w-4 bg-white/35 hover:bg-white/55'
                    }`
                  : `h-2 rounded-full transition-all duration-300 ${
                      i === active
                        ? 'w-8 bg-white'
                        : 'w-2 bg-white/40 hover:bg-white/60'
                    }`
              }
              onClick={() => goTo(i)}
            />
          ))}
        </div>
        {!minimal ? (
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg border border-white/20 px-3 py-1.5 text-sm text-white/90 transition hover:bg-white/10"
              aria-label={t('auth:previousSlide')}
              onClick={() => goTo(active - 1)}
            >
              <ChevronIcon className="inline-block scale-x-[-1] rtl:scale-x-[1]" />
            </button>
            <button
              type="button"
              className="rounded-lg border border-white/20 px-3 py-1.5 text-sm text-white/90 transition hover:bg-white/10"
              aria-label={t('auth:nextSlide')}
              onClick={() => goTo(active + 1)}
            >
              <ChevronIcon className="inline-block rtl:scale-x-[-1]" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
