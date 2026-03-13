import {
    InteractionRequiredAuthError,
    type AccountInfo,
    type AuthenticationResult,
    type SilentRequest,
} from "@azure/msal-browser";

import { authenticator } from "@/authenticationConfiguration";

const API_SCOPE: string = import.meta.env.VITE_API_SCOPE;

export async function acquireAccessToken(): Promise<string> {
    const accounts: Array<AccountInfo> = authenticator.getAllAccounts();
    const silentRequest: SilentRequest = {
        account: accounts[0],
        scopes: [API_SCOPE],
    };
    try {
        const authenticationResult: AuthenticationResult =
            await authenticator.acquireTokenSilent(silentRequest);
        const result: string = authenticationResult.accessToken;
        return result;
    } catch (error: unknown) {
        if (error instanceof InteractionRequiredAuthError) {
            const authenticationResult: AuthenticationResult =
                await authenticator.acquireTokenPopup(silentRequest);
            const result: string = authenticationResult.accessToken;
            return result;
        }
        throw error;
    }
}
