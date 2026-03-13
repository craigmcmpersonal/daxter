import type { i18n, TFunction } from "i18next";

import { ACTION_ON_CREATE_INITIATED } from "@/lib/constants";
import type { ApplicationState, StateAction } from "@/lib/state";
import { Button } from "@/components/ui/button";

interface CreateButtonProperties {
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const BUTTON_LABEL_CREATE: string = "BUTTON_CREATE";

export const CreateButton = (properties: CreateButtonProperties): React.JSX.Element => {
    const isDisabled: boolean =
        properties.state.authenticatedUser === null ||
        properties.state.selectedTypeName === null;

    const onCreateClicked = (): void => {
        properties.dispatchState({ type: ACTION_ON_CREATE_INITIATED });
    };

    return (
        <Button disabled={isDisabled} onClick={onCreateClicked}>
            {properties.translate(BUTTON_LABEL_CREATE)}
        </Button>
    );
};
