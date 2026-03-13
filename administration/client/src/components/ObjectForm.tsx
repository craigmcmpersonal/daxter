import type { i18n, TFunction } from "i18next";
import type { IChangeEvent } from "@rjsf/core";
import Form from "@rjsf/shadcn";
import type { RJSFSchema, UiSchema } from "@rjsf/utils";
import validator from "@rjsf/validator-ajv8";

import { createObject, deleteObject, updateObject } from "@/lib/api-client";
import {
    ACTION_ON_ERROR_OCCURRED,
    ACTION_ON_OBJECT_DELETED,
    ACTION_ON_OBJECT_SAVED,
} from "@/lib/constants";
import type {
    ApplicationState,
    DaxterObject,
    ObjectPayload,
    StateAction,
} from "@/lib/state";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface ObjectFormProperties {
    readonly dispatchState: React.Dispatch<StateAction>;
    readonly reference: React.RefObject<{ cancelled: boolean }>;
    readonly state: ApplicationState;
    readonly translate: TFunction;
    readonly translations: i18n;
}

const BUTTON_LABEL_DELETE: string = "BUTTON_DELETE";
const BUTTON_LABEL_SUBMIT: string = "BUTTON_SUBMIT";
const DIALOG_DELETE_CANCEL_KEY: string = "DIALOG_DELETE_CANCEL";
const DIALOG_DELETE_CONFIRM_KEY: string = "DIALOG_DELETE_CONFIRM";
const DIALOG_DELETE_DESCRIPTION_KEY: string = "DIALOG_DELETE_DESCRIPTION";
const DIALOG_DELETE_TITLE_KEY: string = "DIALOG_DELETE_TITLE";
const ERROR_KEY_OBJECT_STALE: string = "ERROR_OBJECT_STALE";
const ERROR_KEY_UNEXPECTED: string = "ERROR_UNEXPECTED";
const FORM_IDENTIFIER: string = "object-form";
const MODE_CREATING: string = "creating";
const MODE_EDITING: string = "editing";
const PRECONDITION_FAILED_MESSAGE: string = "PRECONDITION_FAILED";

export const ObjectForm = (properties: ObjectFormProperties): React.JSX.Element | null => {
    const isFormVisible: boolean =
        properties.state.mode === MODE_CREATING ||
        properties.state.mode === MODE_EDITING;

    if (!isFormVisible || properties.state.formSchema === null) {
        return null;
    }

    const { $schema: _metaSchema, ...formSchemaWithoutMetaSchema } = properties.state.formSchema;
    const activeFormSchema: RJSFSchema = formSchemaWithoutMetaSchema;
    const activeUiSchema: UiSchema = properties.state.uiSchema ?? {};
    const formData: DaxterObject | undefined =
        properties.state.selectedObject ?? undefined;
    const isEditing: boolean = properties.state.mode === MODE_EDITING;

    const onDeleteConfirmed = async (): Promise<void> => {
        const typeName: string = properties.state.selectedTypeName as string;
        const identifier: string = properties.state.selectedObjectIdentifier as string;
        try {
            await deleteObject(typeName, identifier);
            if (properties.reference.current.cancelled) {
                return;
            }
            properties.dispatchState({
                type: ACTION_ON_OBJECT_DELETED,
                payload: identifier,
            });
        } catch (error: unknown) {
            console.error(error);
            if (properties.reference.current.cancelled) {
                return;
            }
            properties.dispatchState({
                type: ACTION_ON_ERROR_OCCURRED,
                payload: properties.translate(ERROR_KEY_UNEXPECTED),
            });
        }
    };

    const onFormSubmitted = async (event: IChangeEvent): Promise<void> => {
        const objectData: DaxterObject = event.formData as DaxterObject;
        const typeName: string = properties.state.selectedTypeName as string;
        const isCreating: boolean = properties.state.mode === MODE_CREATING;
        try {
            let objectPayload: ObjectPayload;
            if (isCreating) {
                objectPayload = await createObject(typeName, objectData);
            } else {
                const identifier: string =
                    (properties.state.selectedObject as Record<string, unknown>)["identifier"] as string;
                const etag: string = properties.state.selectedObjectETag as string;
                objectPayload = await updateObject(typeName, identifier, objectData, etag);
            }
            if (properties.reference.current.cancelled) {
                return;
            }
            properties.dispatchState({
                type: ACTION_ON_OBJECT_SAVED,
                payload: objectPayload,
            });
        } catch (error: unknown) {
            console.error(error);
            if (properties.reference.current.cancelled) {
                return;
            }
            const errorInstance: Error = error as Error;
            const isPreconditionFailed: boolean =
                errorInstance.message === PRECONDITION_FAILED_MESSAGE;
            const errorMessage: string = isPreconditionFailed
                ? properties.translate(ERROR_KEY_OBJECT_STALE)
                : properties.translate(ERROR_KEY_UNEXPECTED);
            properties.dispatchState({
                type: ACTION_ON_ERROR_OCCURRED,
                payload: errorMessage,
            });
        }
    };

    const formTitle: string = (activeFormSchema.title as string) ?? "";
    const uiSchemaWithHiddenTitle: UiSchema = {
        ...activeUiSchema,
        "ui:title": " ",
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">{formTitle}</h2>
                <div className="flex items-center gap-2">
                    <Button form={FORM_IDENTIFIER} type="submit">
                        {properties.translate(BUTTON_LABEL_SUBMIT)}
                    </Button>
                    {isEditing && (
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="destructive">
                                    {properties.translate(BUTTON_LABEL_DELETE)}
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>
                                        {properties.translate(DIALOG_DELETE_TITLE_KEY)}
                                    </AlertDialogTitle>
                                    <AlertDialogDescription>
                                        {properties.translate(DIALOG_DELETE_DESCRIPTION_KEY)}
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>
                                        {properties.translate(DIALOG_DELETE_CANCEL_KEY)}
                                    </AlertDialogCancel>
                                    <AlertDialogAction onClick={onDeleteConfirmed}>
                                        {properties.translate(DIALOG_DELETE_CONFIRM_KEY)}
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                </div>
            </div>
            <Form
                formData={formData}
                id={FORM_IDENTIFIER}
                onSubmit={onFormSubmitted}
                schema={activeFormSchema}
                uiSchema={uiSchemaWithHiddenTitle}
                validator={validator}
            >
                <></>
            </Form>
        </div>
    );
};
