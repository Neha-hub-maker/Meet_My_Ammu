import { useEffect, useState } from 'react';

export const LANGUAGES = ['en', 'bn'] as const;
export type Language = (typeof LANGUAGES)[number];
const LANGUAGE_KEY = 'meet-my-ammu.cook-language';

export const BANGLA_DISHES = {
  Rice: 'ভাত', 'Chicken curry': 'মুরগির তরকারি', Dal: 'ডাল', 'Fried vegetables': 'ভাজি',
};

export function useCookLanguage() {
  const [language, setLanguage] = useState<Language>(() => {
    try { return window.localStorage.getItem(LANGUAGE_KEY) === 'bn' ? 'bn' : 'en'; }
    catch { return 'en'; }
  });

  useEffect(() => {
    function syncLanguage(event: StorageEvent) {
      if (event.key === LANGUAGE_KEY || event.key === null) {
        setLanguage(window.localStorage.getItem(LANGUAGE_KEY) === 'bn' ? 'bn' : 'en');
      }
    }
    window.addEventListener('storage', syncLanguage);
    return () => window.removeEventListener('storage', syncLanguage);
  }, []);

  function chooseLanguage(next: Language) {
    setLanguage(next);
    try { window.localStorage.setItem(LANGUAGE_KEY, next); }
    catch { /* Keep the current selection usable when browser storage is unavailable. */ }
  }

  return { language, chooseLanguage };
}
