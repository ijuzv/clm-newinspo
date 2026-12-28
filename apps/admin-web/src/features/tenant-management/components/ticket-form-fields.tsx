import { useState } from 'react';
import { Button, Input, TextArea } from '../../../components/ui/index.js';

type Props = {
  subject: string;
  description: string;
  disabled?: boolean;
  submitting?: boolean;
  submitLabel?: string;
  onSubjectChange?: (v: string) => void;
  onDescriptionChange?: (v: string) => void;
  onSubmit?: () => void;
};

/** Shared create / read-only ticket form layout. */
export function TicketFormFields({
  subject,
  description,
  disabled,
  submitting,
  submitLabel = 'Create ticket',
  onSubjectChange,
  onDescriptionChange,
  onSubmit,
}: Props) {
  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <Input
        id="ticket-subject"
        label="Subject"
        value={subject}
        onChange={onSubjectChange ?? (() => undefined)}
        disabled={disabled}
      />
      <TextArea
        id="ticket-body"
        label="Description"
        rows={6}
        value={description}
        onChange={onDescriptionChange ?? (() => undefined)}
        disabled={disabled}
      />
      {!disabled && onSubmit ? (
        <Button
          className="w-full sm:w-auto"
          isDisabled={!subject.trim() || !description.trim()}
          isPending={submitting}
          onPress={onSubmit}
        >
          {submitLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function useTicketFormDraft() {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  return { subject, setSubject, description, setDescription };
}
