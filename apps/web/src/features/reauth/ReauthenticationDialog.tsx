import { Alert, Button, Modal, Spinner } from '@heroui/react';
import { useForm, useStore } from '@tanstack/react-form';
import { Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';
import { reauthenticate } from '@/features/reauth/useReauthenticate';

interface ReauthenticationDialogProps {
  isOpen: boolean;
  operation?: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function ReauthenticationDialog({
  isOpen,
  operation = 'Change account security settings',
  onSuccess,
  onCancel,
}: ReauthenticationDialogProps) {
  const form = useForm({
    defaultValues: {},
    validators: {
      onSubmitAsync: async () => {
        try {
          await reauthenticate();
          return undefined;
        } catch (err) {
          return err instanceof Error ? err.message : 'Authentication failed.';
        }
      },
    },
    onSubmit: () => onSuccess(),
  });

  const isSubmitting = useStore(form.store, (s) => s.isSubmitting);
  const error = useStore(form.store, (s) => s.errorMap.onSubmit);

  useEffect(() => {
    if (isOpen) form.reset();
  }, [isOpen, form]);

  return (
    <Modal>
      <Modal.Backdrop
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onCancel();
        }}
        isDismissable={!isSubmitting}
        isKeyboardDismissDisabled={isSubmitting}
        variant="blur"
        style={{ zIndex: 9999 }}
      >
        <Modal.Container placement="center" className="z-9999">
          <Modal.Dialog className="w-full sm:max-w-105">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void form.handleSubmit();
              }}
              className="flex flex-col"
            >
              <Modal.Header className="flex items-center justify-between gap-3 border-b border-separator px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-default-500" />
                  <span className="text-xs font-medium uppercase tracking-wider">
                    Account security
                  </span>
                </div>

                <span className="rounded-full border border-warning/20 bg-warning/10 px-2 py-1 text-[10px] font-medium text-warning">
                  Verification required
                </span>
              </Modal.Header>

              <Modal.Body className="flex flex-col gap-5 px-5 py-5">
                <div className="flex flex-col items-center text-center">
                  <div className="mb-3 flex size-14 items-center justify-center rounded-xl border border-separator bg-surface-secondary">
                    <Fingerprint className="size-7 text-default-600" strokeWidth={1.5} />
                  </div>

                  <Modal.Heading className="text-xl font-semibold tracking-tight">
                    Prove it's you
                  </Modal.Heading>

                  <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
                    Verify account ownership before making this change.
                  </p>
                </div>

                <div className="flex flex-col gap-1 rounded-lg border border-separator p-3">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-muted">
                    Requested operation
                  </span>
                  <span className="text-sm font-medium">{operation}</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-separator bg-surface-secondary">
                    <KeyRound className="size-4 text-default-500" />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm font-medium">Passkey</span>
                    <span className="text-xs text-muted">Fingerprint, face or device PIN</span>
                  </div>

                  <span className="rounded-full bg-success/10 px-2 py-1 text-[10px] font-medium text-success">
                    Available
                  </span>
                </div>

                {error && (
                  <Alert status="danger">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Title>{error}</Alert.Title>
                    </Alert.Content>
                  </Alert>
                )}
              </Modal.Body>

              <Modal.Footer className="flex flex-col gap-2 border-t border-separator p-5 pt-4">
                <Button type="submit" variant="primary" fullWidth isPending={isSubmitting}>
                  {({ isPending }) => (
                    <>
                      {isPending ? (
                        <Spinner color="current" size="sm" />
                      ) : (
                        <Fingerprint className="size-4" />
                      )}
                      {isPending ? 'Verifying...' : 'Verify account ownership'}
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  fullWidth
                  isDisabled={isSubmitting}
                  onPress={onCancel}
                >
                  Cancel
                </Button>
              </Modal.Footer>
            </form>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
