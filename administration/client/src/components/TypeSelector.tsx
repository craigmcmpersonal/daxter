import type { i18n, TFunction } from "i18next";
import type { RJSFSchema, UiSchema } from "@rjsf/utils";

import {
    fetchFormSchema,
    fetchUiSchema,
    type TypeDescriptor,
} from "@/lib/api-client";
import {
    ACTION_ON_ERROR_OCCURRED,
    ACTION_ON_TYPE_SELECTED,
} from "@/lib/constants";
import type { ApplicationState, StateAction, TypeSelectionPayload } from "@/lib/state";
import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from "@/components/ui/combobox";

interface TypeSelectorProperties {
    readonly availableTypes: Array<TypeDescriptor>;
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const ERROR_KEY_UNEXPECTED: string = "ERROR_UNEXPECTED";
const LABEL_NO_ITEMS_FOUND: string = "LABEL_NO_ITEMS_FOUND";
const PLACEHOLDER_TYPE_SELECTOR: string = "PLACEHOLDER_TYPE_SELECTOR";

export const TypeSelector = (properties: TypeSelectorProperties): React.JSX.Element => {
    const isDisabled: boolean = properties.state.authenticatedUser === null;
    const typeNames: Array<string> = properties.availableTypes.map(
        (item: TypeDescriptor) => item.title
    );

    const onTypeSelected = async (selectedTitle: string): Promise<void> => {
        const matchingType: TypeDescriptor | undefined = properties.availableTypes.find(
            (item: TypeDescriptor) => item.title === selectedTitle
        );
        if (matchingType === undefined) {
            return;
        }
        try {
            const formSchemaData: Record<string, unknown> =
                await fetchFormSchema(matchingType.name);
            const uiSchemaData: Record<string, unknown> =
                await fetchUiSchema(matchingType.name);
            if (properties.reference.current.cancelled) {
                return;
            }
            const payload: TypeSelectionPayload = {
                formSchema: formSchemaData as RJSFSchema,
                selectedTypeName: matchingType.name,
                uiSchema: uiSchemaData as UiSchema,
            };
            properties.dispatchState({
                type: ACTION_ON_TYPE_SELECTED,
                payload: payload,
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

    const onValueChange = (value: unknown): void => {
        const selectedValue: string = value as string;
        if (selectedValue) {
            onTypeSelected(selectedValue);
        }
    };

    return (
        <Combobox
            items={typeNames}
            disabled={isDisabled}
            onValueChange={onValueChange}
        >
            <ComboboxInput
                placeholder={properties.translate(PLACEHOLDER_TYPE_SELECTOR)}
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
