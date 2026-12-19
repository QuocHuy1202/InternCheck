import { createContext, useContext, useState } from "react";
import { translations } from "./translations";

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem("lang") || "vi");

  const setLang = (next) => {
    localStorage.setItem("lang", next);
    setLangState(next);
  };

  const toggleLang = () => setLang(lang === "vi" ? "en" : "vi");

  const t = (key, params = {}) => {
    const parts = key.split(".");
    let val = translations[lang] || translations.vi;
    for (const p of parts) {
      val = val?.[p];
    }
    if (typeof val !== "string") return val ?? key;
    return Object.entries(params).reduce(
      (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
      val
    );
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
