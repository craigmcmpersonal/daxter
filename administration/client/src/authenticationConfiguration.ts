import { LogLevel, PublicClientApplication } from "@azure/msal-browser"

const CLIENT_IDENTIFIER: string = import.meta.env.VITE_CLIENT_IDENTIFIER;
const TENANT_IDENTIFIER: string = import.meta.env.VITE_TENANT_IDENTIFIER;

const AZURE_AD_AUTHORITY_BASE_URL: string = "https://login.microsoftonline.com/";
const REDIRECT_URI: string = "http://localhost:5173";

const authority: string = AZURE_AD_AUTHORITY_BASE_URL + TENANT_IDENTIFIER;

export const authenticationConfiguration = {
  auth: {
    clientId: CLIENT_IDENTIFIER,
    authority: authority,
    redirectUri: REDIRECT_URI,
    postLogoutRedirectUri: "/",
    navigateToLoginRequestUrl: false,
  },
  cache: {
    cacheLocation: "sessionStorage",
    storeAuthStateInCookie: false,
  },
  system: {
    loggerOptions: {
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) {
          return
        }
        switch (level) {
          case LogLevel.Error:
            console.error(message)
            return
          case LogLevel.Info:
            console.info(message)
            return
          case LogLevel.Verbose:
            console.debug(message)
            return
          case LogLevel.Warning:
            console.warn(message)
            return
          default:
            return
        }
      },
    },
  },
}

export const loginRequest = {
  scopes: [],
}

export const authenticator = new PublicClientApplication(authenticationConfiguration)
await authenticator.initialize()
await authenticator.handleRedirectPromise()
