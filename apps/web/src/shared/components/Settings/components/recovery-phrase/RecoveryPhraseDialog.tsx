import { Alert, Button, Label, Modal, Switch } from '@heroui/react';
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { Copy, Download } from 'lucide-react';
import { useMemo } from 'react';

type RecoveryPhraseDialogProps = {
  saved: boolean;
  onSaved?: (words: string[]) => void;
};

function RecoveryPhraseBody({ onSaved }: { onSaved?: (words: string[]) => void }) {
  const words = useMemo(() => generateMnemonic(wordlist, 128).split(' '), []);

  function copy() {
    void navigator.clipboard?.writeText(words.join(' '));
  }

  function download() {
    const content = [
      'SLIC recovery phrase',
      '',
      ...words.map((word, index) => `${index + 1}. ${word}`),
      '',
      'Keep this file offline. Anyone with these words can recover your account.',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'slic-recovery-phrase.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <Modal.Body>
        <div className="group flex flex-col gap-4 p-1">
          <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Shown only once</Alert.Title>
              <Alert.Description>
                Write these 12 words down in order. Anyone who has them can recover your account.
              </Alert.Description>
            </Alert.Content>
          </Alert>
          <Switch>
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
              <Label>Show words</Label>
            </Switch.Content>
          </Switch>
          <ol className="grid grid-cols-2 gap-2 blur-md transition-[filter] select-none group-has-[input:checked]:blur-none group-has-[input:checked]:select-text sm:grid-cols-3">
            {words.map((word, index) => (
              <li
                key={`${index}-${word}`}
                className="flex items-baseline gap-2 rounded-xl bg-default px-3 py-2"
              >
                <span className="w-4 text-right text-xs tabular-nums text-muted">{index + 1}</span>
                <span className="font-mono text-sm">{word}</span>
              </li>
            ))}
          </ol>
        </div>
      </Modal.Body>
      <Modal.Footer className="flex-wrap">
        <Button variant="tertiary" onPress={copy}>
          <Copy size={14} />
          Copy
        </Button>
        <Button variant="tertiary" onPress={download}>
          <Download size={14} />
          Download
        </Button>
        <Button slot="close" onPress={() => onSaved?.(words)}>
          I’ve saved it
        </Button>
      </Modal.Footer>
    </>
  );
}

export function RecoveryPhraseDialog({ saved, onSaved }: RecoveryPhraseDialogProps) {
  return (
    <Modal>
      <Button size="sm" variant={saved ? 'tertiary' : 'primary'}>
        {saved ? 'Create new phrase' : 'Create phrase'}
      </Button>
      <Modal.Backdrop>
        <Modal.Container size="md">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading className="text-lg font-semibold">Your recovery phrase</Modal.Heading>
            </Modal.Header>
            <RecoveryPhraseBody onSaved={onSaved} />
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
