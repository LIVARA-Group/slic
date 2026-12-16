import { Button, Modal } from '@heroui/react';

interface Props {
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm?: () => void;
  isPending?: boolean;
  variant?: 'tertiary' | 'outline' | 'danger';
}

/** Reusable confirmation action built with HeroUI Modal. */
export function ConfirmButton({
  label,
  title,
  description,
  confirmLabel,
  onConfirm,
  isPending,
  variant = 'tertiary',
}: Props) {
  return (
    <Modal>
      <Button size="sm" variant={variant}>
        {label}
      </Button>
      <Modal.Backdrop>
        <Modal.Container size="sm">
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading className="text-lg font-semibold">{title}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">{description}</p>
            </Modal.Body>
            <Modal.Footer>
              <Button slot="close" variant="tertiary">
                Cancel
              </Button>
              <Button isDisabled={isPending} slot="close" variant="danger" onPress={onConfirm}>
                {isPending ? 'Loading...' : confirmLabel}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
