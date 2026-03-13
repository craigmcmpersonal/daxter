import { useState } from "react";
import type { i18n, TFunction } from "i18next";

import { searchObjects } from "@/lib/api-client";
import {
    ACTION_ON_ERROR_OCCURRED,
    ACTION_ON_SEARCH_COMPLETED,
} from "@/lib/constants";
import type { ApplicationState, SearchResult, StateAction } from "@/lib/state";
import { Button } from "@/components/ui/button";
import {
    Combobox,
    ComboboxContent,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface SearchBarProperties {
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const BOOLEAN_VALUE_FALSE: string = "false";
const BOOLEAN_VALUE_TRUE: string = "true";
const BUTTON_LABEL_SEARCH: string = "BUTTON_SEARCH";
const ERROR_KEY_UNEXPECTED: string = "ERROR_UNEXPECTED";
const LABEL_NO: string = "LABEL_NO";
const LABEL_YES: string = "LABEL_YES";
const PLACEHOLDER_SEARCH: string = "PLACEHOLDER_SEARCH";
const PROPERTY_TYPE_BOOLEAN: string = "boolean";

export const SearchBar = (properties: SearchBarProperties): React.JSX.Element => {
    const [searchTerm, setSearchTerm] = useState<string>("");
    const [selectedBooleanValue, setSelectedBooleanValue] = useState<string | null>(null);

    const isDisabled: boolean =
        properties.state.authenticatedUser === null ||
        properties.state.selectedTypeName === null;

    const isBooleanProperty: boolean =
        properties.state.selectedSearchableProperty?.type === PROPERTY_TYPE_BOOLEAN;

    const executeSearch = async (term: string): Promise<void> => {
        const typeName: string = properties.state.selectedTypeName as string;
        const attributeName: string | undefined =
            properties.state.selectedSearchableProperty?.name ?? undefined;
        try {
            const results: Array<SearchResult> = await searchObjects(
                typeName,
                term,
                attributeName
            );
            if (properties.reference.current.cancelled) {
                return;
            }
            properties.dispatchState({
                type: ACTION_ON_SEARCH_COMPLETED,
                payload: results,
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

    const onSearchClicked = async (): Promise<void> => {
        if (isBooleanProperty) {
            if (selectedBooleanValue === null) {
                return;
            }
            await executeSearch(selectedBooleanValue);
            return;
        }
        const trimmedSearchTerm: string = searchTerm.trim();
        if (trimmedSearchTerm.length === 0) {
            return;
        }
        await executeSearch(trimmedSearchTerm);
    };

    const onInputChanged = (event: React.ChangeEvent<HTMLInputElement>): void => {
        setSearchTerm(event.target.value);
    };

    const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
        if (event.key === "Enter") {
            onSearchClicked();
        }
    };

    const onBooleanValueChange = (value: unknown): void => {
        const selectedLabel: string = value as string;
        const yesLabel: string = properties.translate(LABEL_YES);
        const isTrueSelected: boolean = selectedLabel === yesLabel;
        const booleanValue: string = isTrueSelected ? BOOLEAN_VALUE_TRUE : BOOLEAN_VALUE_FALSE;
        setSelectedBooleanValue(booleanValue);
    };

    const yesLabel: string = properties.translate(LABEL_YES);
    const noLabel: string = properties.translate(LABEL_NO);
    const booleanOptions: Array<string> = [yesLabel, noLabel];

    const renderBooleanInput = (): React.JSX.Element => {
        return (
            <Combobox
                items={booleanOptions}
                disabled={isDisabled}
                onValueChange={onBooleanValueChange}
            >
                <ComboboxInput
                    placeholder={properties.translate(PLACEHOLDER_SEARCH)}
                    disabled={isDisabled}
                />
                <ComboboxContent>
                    <ComboboxList>
                        {(item: string) => (
                            <ComboboxItem key={item} value={item}>
                                {item}
                            </ComboboxItem>
                        )}
                    </ComboboxList>
                </ComboboxContent>
            </Combobox>
        );
    };

    const renderTextInput = (): React.JSX.Element => {
        return (
            <Input
                disabled={isDisabled}
                onChange={onInputChanged}
                onKeyDown={onKeyDown}
                placeholder={properties.translate(PLACEHOLDER_SEARCH)}
                type="search"
                value={searchTerm}
            />
        );
    };

    return (
        <Field orientation="horizontal">
            {isBooleanProperty ? renderBooleanInput() : renderTextInput()}
            <Button disabled={isDisabled} onClick={onSearchClicked}>
                {properties.translate(BUTTON_LABEL_SEARCH)}
            </Button>
        </Field>
    );
};
