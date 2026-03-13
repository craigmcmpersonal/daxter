/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_API_SCOPE: string;
    readonly VITE_CLIENT_IDENTIFIER: string;
    readonly VITE_TENANT_IDENTIFIER: string;
    readonly VITE_TENANT_SUBDOMAIN: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
