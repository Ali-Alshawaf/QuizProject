import { createContext, useContext, useState, ReactNode } from 'react';
import type { Lang } from '../i18n/translations';

interface LangContextType {
  lang: Lang;
  setLang: (l: Lang) => void;
  isRtl: boolean;
}

const LangContext = createContext<LangContextType>(null!);

export function LangProvider({ children }: { children: ReactNode }) {
  const stored = (localStorage.getItem('lang') as Lang) || 'en';
  const [lang, setLangState] = useState<Lang>(stored);

  const setLang = (l: Lang) => {
    localStorage.setItem('lang', l);
    setLangState(l);
    document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = l;
  };

  // Apply on mount
  useState(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  });

  return (
    <LangContext.Provider value={{ lang, setLang, isRtl: lang === 'ar' }}>
      {children}
    </LangContext.Provider>
  );
}

export const useLang = () => useContext(LangContext);
