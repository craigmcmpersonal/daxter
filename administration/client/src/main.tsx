import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { MsalProvider } from "@azure/msal-react"

import "./index.css"
import "@/lib/globalization"
import { App } from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { authenticator } from "@/authenticationConfiguration.ts"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MsalProvider instance={authenticator}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </MsalProvider>
  </StrictMode>
)
