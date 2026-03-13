import type { i18n, TFunction } from "i18next";
import { UserRound } from "lucide-react";
import { useEffect } from "react";

import { useMsal } from "@azure/msal-react";

import { loginRequest } from "@/authenticationConfiguration";
import {
    ACTION_ON_ERROR_OCCURRED,
    ACTION_ON_SIGN_IN_COMPLETED,
    ACTION_ON_SIGN_OUT_COMPLETED,
} from "@/lib/constants";
import type { ApplicationState, AuthenticatedUser, StateAction } from "@/lib/state";
import { Button } from "@/components/ui/button";

interface SignInButtonProperties {
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const BUTTON_LABEL_SIGN_IN: string = "BUTTON_SIGN_IN";
const BUTTON_LABEL_SIGN_OUT: string = "BUTTON_SIGN_OUT";
const ERROR_KEY_SIGN_IN_FAILED: string = "ERROR_SIGN_IN_FAILED";
const ERROR_KEY_UNEXPECTED: string = "ERROR_UNEXPECTED";

function buildAuthenticatedUser(
    account: { homeAccountId: string; name?: string; username: string }
): AuthenticatedUser {
    const result: AuthenticatedUser = {
        accountIdentifier: account.homeAccountId,
        displayName: account.name ?? account.username,
        username: account.username,
    };
    return result;
}

export const SignInButton = (properties: SignInButtonProperties): React.JSX.Element => {
    const { instance: authenticator } = useMsal();
    const isSignedIn: boolean = properties.state.authenticatedUser !== null;

    useEffect(() => {
        const accounts = authenticator.getAllAccounts();
        if (accounts.length > 0) {
            authenticator.setActiveAccount(accounts[0]);
            const authenticatedUser: AuthenticatedUser = buildAuthenticatedUser(accounts[0]);
            properties.dispatchState({
                type: ACTION_ON_SIGN_IN_COMPLETED,
                payload: authenticatedUser,
            });
        }
    }, [authenticator]);

    const onSignInClicked = async (): Promise<void> => {
        try {
            await authenticator.loginRedirect(loginRequest);
        } catch (error: unknown) {
            console.error(error);
            if (properties.reference.current.cancelled) {
                return;
            }
            const errorMessage: string = properties.translate(ERROR_KEY_SIGN_IN_FAILED);
            properties.dispatchState({
                type: ACTION_ON_ERROR_OCCURRED,
                payload: errorMessage,
            });
        }
    };

    const onSignOutClicked = async (): Promise<void> => {
        try {
            properties.dispatchState({ type: ACTION_ON_SIGN_OUT_COMPLETED });
            await authenticator.logoutRedirect();
        } catch (error: unknown) {
            console.error(error);
            if (properties.reference.current.cancelled) {
                return;
            }
            const errorMessage: string = properties.translate(ERROR_KEY_UNEXPECTED);
            properties.dispatchState({
                type: ACTION_ON_ERROR_OCCURRED,
                payload: errorMessage,
            });
        }
    };

    const buttonLabel: string = isSignedIn
        ? properties.translate(BUTTON_LABEL_SIGN_OUT)
        : properties.translate(BUTTON_LABEL_SIGN_IN);

    return (
        <Button
            variant="outline"
            onClick={isSignedIn ? onSignOutClicked : onSignInClicked}
        >
            <UserRound />
            {buttonLabel}
        </Button>
    );
};
