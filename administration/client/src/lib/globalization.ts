import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import commonTranslations from "@/locales/common.json";

const FALLBACK_LANGUAGE: string = "en";
const NAMESPACE_COMMON: string = "common";

const i18nextWithReact: typeof i18next = i18next.use(initReactI18next);

const initializationConfiguration = {
    defaultNS: NAMESPACE_COMMON,
    interpolation: {
        escapeValue: false,
    },
    lng: FALLBACK_LANGUAGE,
    resources: {
        en: {
            common: commonTranslations,
        },
    },
};

i18nextWithReact.init(initializationConfiguration);
