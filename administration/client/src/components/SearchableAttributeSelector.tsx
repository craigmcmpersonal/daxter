import { useEffect } from "react";
import type { i18n, TFunction } from "i18next";

import { fetchSearchableProperties } from "@/lib/api-client";
import {
    ACTION_ON_ERROR_OCCURRED,
    ACTION_ON_SEARCHABLE_PROPERTIES_LOADED,
    ACTION_ON_SEARCHABLE_PROPERTY_SELECTED,
} from "@/lib/constants";
import type {
    ApplicationState,
    SearchablePropertyDescriptor,
    StateAction,
} from "@/lib/state";
import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from "@/components/ui/combobox";

interface SearchableAttributeSelectorProperties {
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const ERROR_KEY_UNEXPECTED: string = "ERROR_UNEXPECTED";
const LABEL_NO_ITEMS_FOUND: string = "LABEL_NO_ITEMS_FOUND";
const PLACEHOLDER_SEARCHABLE_ATTRIBUTE: string = "PLACEHOLDER_SEARCHABLE_ATTRIBUTE";

export const SearchableAttributeSelector = (
    properties: SearchableAttributeSelectorProperties
): React.JSX.Element => {
    const isDisabled: boolean =
        properties.state.authenticatedUser === null ||
        properties.state.selectedTypeName === null;

    useEffect(() => {
        if (properties.state.selectedTypeName === null) {
            return;
        }
        const loadSearchableProperties = async (): Promise<void> => {
            try {
                const typeName: string = properties.state.selectedTypeName as string;
                const descriptors: Array<SearchablePropertyDescriptor> =
                    await fetchSearchableProperties(typeName);
                if (properties.reference.current.cancelled) {
                    return;
                }
                properties.dispatchState({
                    type: ACTION_ON_SEARCHABLE_PROPERTIES_LOADED,
                    payload: descriptors,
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
        loadSearchableProperties();
    }, [properties.state.selectedTypeName, properties.dispatchState, properties.reference, properties.translate]);

    const propertyTitles: Array<string> = properties.state.searchableProperties.map(
        (item: SearchablePropertyDescriptor) => item.title
    );

    const onValueChange = (value: unknown): void => {
        const selectedTitle: string = value as string;
        const matchingProperty: SearchablePropertyDescriptor | undefined =
            properties.state.searchableProperties.find(
                (item: SearchablePropertyDescriptor) => item.title === selectedTitle
            );
        const payload: SearchablePropertyDescriptor | null = matchingProperty ?? null;
        properties.dispatchState({
            type: ACTION_ON_SEARCHABLE_PROPERTY_SELECTED,
            payload: payload,
        });
    };

    return (
        <Combobox
            items={propertyTitles}
            disabled={isDisabled}
            onValueChange={onValueChange}
        >
            <ComboboxInput
                placeholder={properties.translate(PLACEHOLDER_SEARCHABLE_ATTRIBUTE)}
                disabled={isDisabled}
            />
            <ComboboxContent>
                <ComboboxEmpty>
                    {properties.translate(LABEL_NO_ITEMS_FOUND)}
                </ComboboxEmpty>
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
