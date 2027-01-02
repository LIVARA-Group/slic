import { Button, Input, Label, TextField } from '@heroui/react';
import { useState } from 'react';
import { useRenamePasskeyMutation } from './api/rename-passkey.mutation';

export function RenamePasskeyForm({ id, currentName }: { id: string; currentName: string }) {
  const [name, setName] = useState(currentName);
  const rename = useRenamePasskeyMutation();
  const trimmed = name.trim();

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed) rename.mutate({ id, name: trimmed });
      }}
    >
      <TextField className="flex-1" value={name} onChange={setName} maxLength={100}>
        <Label>Passkey name</Label>
        <Input placeholder="e.g. Work laptop" />
      </TextField>
      <Button
        type="submit"
        size="sm"
        variant="outline"
        isPending={rename.isPending}
        isDisabled={!trimmed || trimmed === currentName}
      >
        Save
      </Button>
    </form>
  );
}
