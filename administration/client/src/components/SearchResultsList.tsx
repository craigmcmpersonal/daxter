import type { i18n, TFunction } from "i18next";
import { CheckIcon } from "lucide-react";

import { retrieveObject } from "@/lib/api-client";
import {
    ACTION_ON_ERROR_OCCURRED,
    ACTION_ON_OBJECT_SELECTED,
} from "@/lib/constants";
import type {
    ApplicationState,
    ObjectPayload,
    ObjectSelectionPayload,
    SearchResult,
    StateAction,
} from "@/lib/state";
import { Button } from "@/components/ui/button";

interface SearchResultsListProperties {
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const ERROR_KEY_UNEXPECTED: string = "ERROR_UNEXPECTED";
const SEARCH_RESULT_PROPERTY_IDENTIFIER: string = "identifier";
const SEARCH_RESULT_PROPERTY_NAME: string = "name";

export const SearchResultsList = (
    properties: SearchResultsListProperties
): React.JSX.Element | null => {
    if (properties.state.searchResults.length === 0) {
        return null;
    }

    const onResultClicked = async (identifier: string): Promise<void> => {
        const typeName: string = properties.state.selectedTypeName as string;
        try {
            const objectPayload: ObjectPayload = await retrieveObject(typeName, identifier);
            if (properties.reference.current.cancelled) {
                return;
            }
            const selectionPayload: ObjectSelectionPayload = {
                identifier: identifier,
                objectPayload: objectPayload,
            };
            properties.dispatchState({
                type: ACTION_ON_OBJECT_SELECTED,
                payload: selectionPayload,
            });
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

    const selectedIdentifier: string | null = properties.state.selectedObjectIdentifier;

    return (
        <div className="space-y-1">
            {properties.state.searchResults.map((item: SearchResult) => {
                const identifier: string = item[SEARCH_RESULT_PROPERTY_IDENTIFIER] as string;
                const displayName: string =
                    (item[SEARCH_RESULT_PROPERTY_NAME] as string) ?? identifier;
                const isSelected: boolean = identifier === selectedIdentifier;
                const onClicked = (): void => {
                    onResultClicked(identifier);
                };
                return (
                    <Button
                        className="w-full justify-start"
                        key={identifier}
                        onClick={onClicked}
                        variant={isSelected ? "secondary" : "ghost"}
                    >
                        {isSelected && (
                            <CheckIcon className="mr-2 h-4 w-4 shrink-0" />
                        )}
                        {displayName}
                    </Button>
                );
            })}
        </div>
    );
};
