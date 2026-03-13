import { useEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { fetchTypes, type TypeDescriptor } from "@/lib/api-client";
import { RESOURCE_FILE_DEFAULT } from "@/lib/constants";
import {
    ACTION_ON_ERROR_OCCURRED,
    initializeState,
    reduceState,
} from "@/lib/state";
import { CreateButton } from "@/components/CreateButton";
import { ErrorBanner } from "@/components/ErrorBanner";
import { ObjectForm } from "@/components/ObjectForm";
import { SearchableAttributeSelector } from "@/components/SearchableAttributeSelector";
import { SearchBar } from "@/components/SearchBar";
import { SearchResultsList } from "@/components/SearchResultsList";
import { SignInButton } from "@/components/SignInButton";
import { TypeSelector } from "@/components/TypeSelector";

const ERROR_KEY_UNEXPECTED: string = "ERROR_UNEXPECTED";

export const App = () => {
    const { t: translate, i18n: translations } = useTranslation(RESOURCE_FILE_DEFAULT);
    const [state, dispatchState] = useReducer(reduceState, undefined, initializeState);
    const reference = useRef({ cancelled: false });
    const [availableTypes, setAvailableTypes] = useState<Array<TypeDescriptor>>([]);

    useEffect(() => {
        reference.current.cancelled = false;
        const currentReference = reference.current;
        return () => {
            currentReference.cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (state.authenticatedUser === null) {
            setAvailableTypes([]);
            return;
        }
        const loadTypes = async (): Promise<void> => {
            try {
                const types: Array<TypeDescriptor> = await fetchTypes();
                if (reference.current.cancelled) {
                    return;
                }
                setAvailableTypes(types);
            } catch (error: unknown) {
                console.error(error);
                if (reference.current.cancelled) {
                    return;
                }
                const errorMessage: string = translate(ERROR_KEY_UNEXPECTED);
                dispatchState({
                    type: ACTION_ON_ERROR_OCCURRED,
                    payload: errorMessage,
                });
            }
        };
        loadTypes();
    }, [state.authenticatedUser, translate]);

    return (
        <div className="max-w-6xl mx-auto px-6 py-8 space-y-6" data-language={translations.language}>
            <div className="flex items-center gap-2">
                <SignInButton
                    dispatchState={dispatchState}
                    reference={reference}
                    state={state}
                    translate={translate}
                    translations={translations}
                />
                <div className="min-w-[125px]">
                    <TypeSelector
                        availableTypes={availableTypes}
                        dispatchState={dispatchState}
                        reference={reference}
                        state={state}
                        translate={translate}
                        translations={translations}
                    />
                </div>
                <div className="min-w-[125px]">
                    <SearchableAttributeSelector
                        dispatchState={dispatchState}
                        reference={reference}
                        state={state}
                        translate={translate}
                        translations={translations}
                    />
                </div>
                <div className="max-w-[250px]">
                    <SearchBar
                        dispatchState={dispatchState}
                        reference={reference}
                        state={state}
                        translate={translate}
                        translations={translations}
                    />
                </div>
                <CreateButton
                    dispatchState={dispatchState}
                    reference={reference}
                    state={state}
                    translate={translate}
                    translations={translations}
                />
            </div>
            <ErrorBanner
                dispatchState={dispatchState}
                reference={reference}
                state={state}
                translate={translate}
                translations={translations}
            />
            <SearchResultsList
                dispatchState={dispatchState}
                reference={reference}
                state={state}
                translate={translate}
                translations={translations}
            />
            <ObjectForm
                dispatchState={dispatchState}
                reference={reference}
                state={state}
                translate={translate}
                translations={translations}
            />
        </div>
    );
};
