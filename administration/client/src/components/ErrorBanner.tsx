import type { i18n, TFunction } from "i18next";

import { ACTION_ON_ERROR_DISMISSED } from "@/lib/constants";
import type { ApplicationState, StateAction } from "@/lib/state";
import { Button } from "@/components/ui/button";

interface ErrorBannerProperties {
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const BUTTON_LABEL_DISMISS: string = "BUTTON_DISMISS_ERROR";

export const ErrorBanner = (properties: ErrorBannerProperties): React.JSX.Element | null => {
    if (properties.state.errorMessage === null) {
        return null;
    }

    const onDismissClicked = (): void => {
        properties.dispatchState({ type: ACTION_ON_ERROR_DISMISSED });
    };

    return (
        <div className="flex items-center gap-2 rounded border border-red-300 bg-red-50 p-3 text-red-700 dark:border-red-700 dark:bg-red-950 dark:text-red-300">
            <span className="flex-1">{properties.state.errorMessage}</span>
            <Button variant="ghost" size="sm" onClick={onDismissClicked}>
                {properties.translate(BUTTON_LABEL_DISMISS)}
            </Button>
        </div>
    );
};
