import { Alert, Button, Chip, Input } from '@heroui/react';
import type { GenerateRecoveryPhraseResponse } from '@repo/shared';
import { ArrowLeft, ArrowRight, Check, Copy, Download, KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useConfirmPhraseMutation } from '@/features/recovery/api/confirm-phrase.mutation';
import { useGeneratePhraseMutation } from '@/features/recovery/api/generate-phrase.mutation';

type Step = 'intro' | 'save' | 'verify' | 'complete';

interface RecoveryPhraseSetupProps {
  hasRecoveryPhrase: boolean;
}

function getChallengePositions(): number[] {
  const positions = new Set<number>();

  while (positions.size < 3) {
    const value = new Uint32Array(1);
    crypto.getRandomValues(value);

    const random = value.at(0);

    if (random !== undefined) {
      positions.add(random % 12);
    }
  }

  return [...positions].sort((a, b) => a - b);
}

export function RecoveryPhraseSetup({ hasRecoveryPhrase }: RecoveryPhraseSetupProps) {
  const [step, setStep] = useState<Step>('intro');
  const [phrase, setPhrase] = useState<GenerateRecoveryPhraseResponse['phrase'] | null>(null);
  const [visible, setVisible] = useState(false);
  const [stored, setStored] = useState(false);
  const [positions, setPositions] = useState<number[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const generateMutation = useGeneratePhraseMutation();
  const confirmMutation = useConfirmPhraseMutation();

  const words = phrase?.split(' ') ?? [];

  const isVerified =
    positions.length === 3 &&
    positions.every(
      (position) => answers[position]?.trim().toLowerCase() === words[position]?.toLowerCase(),
    );

  async function generate() {
    setActionError(null);
    setPhrase(null);
    setVisible(false);
    setStored(false);

    try {
      const result = await generateMutation.mutateAsync();

      setPhrase(result.phrase);
      setStep('save');
    } catch {
      // The mutation exposes its error state.
    }
  }

  async function copyPhrase() {
    if (!phrase) return;

    try {
      await navigator.clipboard.writeText(phrase);
      setActionError(null);
    } catch {
      setActionError('Could not access the clipboard. Please copy the words manually.');
    }
  }

  function downloadPhrase() {
    if (!phrase) return;

    const content = [
      'SLIC recovery phrase',
      '',
      ...words.map((word, index) => `${index + 1}. ${word}`),
      '',
      'Keep this file offline and private.',
      'Anyone with these words can recover your account.',
    ].join('\n');

    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));

    const link = document.createElement('a');
    link.href = url;
    link.download = 'slic-recovery-phrase.txt';
    link.click();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function startVerification() {
    if (!phrase || !stored) return;

    setActionError(null);
    setPositions(getChallengePositions());
    setAnswers({});
    setStep('verify');
  }

  async function confirm() {
    if (!phrase || !isVerified) return;

    setActionError(null);

    try {
      await confirmMutation.mutateAsync({ phrase });
      setStep('complete');
      setPhrase(null);
      setAnswers({});
    } catch {
      // Keep the phrase available so the user can retry.
    }
  }

  const stepNumber = {
    intro: 1,
    save: 2,
    verify: 3,
    complete: 3,
  }[step];

  if (step === 'intro') {
    return (
      <div className="flex flex-col gap-4">
        {hasRecoveryPhrase && (
          <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Replace existing phrase</Alert.Title>
              <Alert.Description>
                Your current recovery phrase remains valid until the new phrase is successfully
                confirmed.
              </Alert.Description>
            </Alert.Content>
          </Alert>
        )}

        <div className="flex flex-col gap-2 rounded-xl border border-separator p-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck size={16} />
            Before you continue
          </div>

          <ul className="list-inside list-disc space-y-1.5 text-sm text-muted">
            <li>Your phrase contains 12 words.</li>
            <li>It will only be displayed during creation.</li>
            <li>Anyone with your phrase can recover your account.</li>
            <li>Store it somewhere private and offline.</li>
          </ul>
        </div>

        {generateMutation.isError && (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Generation failed</Alert.Title>
              <Alert.Description>
                {generateMutation.error.message || 'An unexpected error occurred.'}
              </Alert.Description>
            </Alert.Content>
          </Alert>
        )}

        <Button
          className="w-full"
          onPress={() => void generate()}
          isPending={generateMutation.isPending}
        >
          <KeyRound size={16} />
          {generateMutation.isPending ? 'Generating...' : 'Generate recovery phrase'}
          {!generateMutation.isPending && <ArrowRight size={16} />}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <span className="font-semibold">
            {step === 'save' ? 'Save your recovery phrase' : 'Verify your recovery phrase'}
          </span>
          <span className="text-xs text-muted">Recovery phrase setup</span>
        </div>

        <Chip size="sm" variant="soft">
          Step {stepNumber} of 3
        </Chip>
      </div>

      <div
        role="progressbar"
        aria-label="Recovery phrase setup progress"
        aria-valuemin={1}
        aria-valuemax={3}
        aria-valuenow={stepNumber}
        className="flex gap-1.5"
      >
        {[1, 2, 3].map((number) => (
          <div
            key={number}
            aria-hidden="true"
            className={`h-1 flex-1 rounded-full ${
              number <= stepNumber ? 'bg-foreground' : 'bg-default'
            }`}
          />
        ))}
      </div>

      {step === 'save' && (
        <>
          <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>Shown only once</Alert.Title>
              <Alert.Description>
                Write down all 12 words in the correct order. SLIC cannot show this phrase again.
              </Alert.Description>
            </Alert.Content>
          </Alert>

          <div className="flex items-center justify-between rounded-xl border border-separator px-3 py-2">
            <Button size="sm" variant="tertiary" onPress={() => setVisible((value) => !value)}>
              {visible ? 'Hide words' : 'Show words'}
            </Button>

            <span className="text-xs text-muted">12 words</span>
          </div>

          <div className="relative">
            <ol
              className={`grid grid-cols-2 gap-2 transition-[filter] sm:grid-cols-3 ${
                visible ? '' : 'select-none blur-md'
              }`}
            >
              {words.map((word, index) => (
                <li
                  key={index}
                  className="flex min-w-0 items-baseline gap-2 rounded-lg border border-separator bg-default/40 px-3 py-2.5"
                >
                  <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted">
                    {index + 1}
                  </span>
                  <span className="truncate font-mono text-sm">{word}</span>
                </li>
              ))}
            </ol>

            {!visible && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <span className="rounded-lg border border-separator bg-overlay px-3 py-2 text-sm font-medium shadow-sm">
                  <KeyRound size={14} className="mr-2 inline" />
                  Recovery words hidden
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onPress={() => void copyPhrase()}>
              <Copy size={15} />
              Copy phrase
            </Button>

            <Button variant="outline" onPress={downloadPhrase}>
              <Download size={15} />
              Download
            </Button>
          </div>

          {actionError && (
            <Alert status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>{actionError}</Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-separator p-3">
            <input
              type="checkbox"
              checked={stored}
              onChange={(event) => setStored(event.target.checked)}
              className="mt-0.5 size-4 accent-current"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">I've stored my recovery phrase</span>
              <span className="text-xs text-muted">I have saved all 12 words somewhere safe.</span>
            </span>
          </label>

          <Button className="w-full" isDisabled={!stored} onPress={startVerification}>
            Continue to verification
            <ArrowRight size={16} />
          </Button>
        </>
      )}

      {step === 'verify' && (
        <>
          <p className="text-sm text-muted">
            Enter the requested words from your recovery phrase to confirm that you have saved it
            correctly.
          </p>

          <div className="flex flex-col gap-3">
            {positions.map((position) => (
              <div key={position} className="flex flex-col gap-1.5">
                <label className="text-sm font-medium" htmlFor={`recovery-word-${position}`}>
                  Word #{position + 1}
                </label>

                <Input
                  id={`recovery-word-${position}`}
                  placeholder={`Enter word ${position + 1}`}
                  value={answers[position] ?? ''}
                  onChange={(event) => {
                    setAnswers((previous) => ({
                      ...previous,
                      [position]: event.target.value,
                    }));
                  }}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </div>
            ))}
          </div>

          {confirmMutation.isError && (
            <Alert status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Confirmation failed</Alert.Title>
                <Alert.Description>
                  {confirmMutation.error.message || 'An unexpected error occurred.'}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          <div className="flex gap-2">
            <Button
              variant="tertiary"
              onPress={() => {
                setStep('save');
                setAnswers({});
                confirmMutation.reset();
              }}
            >
              <ArrowLeft size={16} />
              Back
            </Button>

            <Button
              className="flex-1"
              isDisabled={!isVerified || confirmMutation.isPending}
              isPending={confirmMutation.isPending}
              onPress={() => void confirm()}
            >
              Confirm phrase
              <Check size={16} />
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
