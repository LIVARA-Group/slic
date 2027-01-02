import { useCallback, useRef, useState } from 'react';
import { ReauthenticationDialog } from '@/features/reauth/ReauthenticationDialog';
import { ReauthenticationContext } from '@/features/reauth/reauthentication.context';

interface PendingRequest {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
}

export function ReauthenticationProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const pendingRef = useRef<PendingRequest | null>(null);

  const request = useCallback((): Promise<void> => {
    if (pendingRef.current) {
      return pendingRef.current.promise;
    }

    let resolve!: () => void;
    let reject!: (error: Error) => void;

    const promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    pendingRef.current = {
      promise,
      resolve,
      reject,
    };

    setIsOpen(true);

    return promise;
  }, []);

  const handleSuccess = useCallback(() => {
    const pending = pendingRef.current;

    pendingRef.current = null;
    setIsOpen(false);

    pending?.resolve();
  }, []);

  const handleCancel = useCallback(() => {
    const pending = pendingRef.current;

    pendingRef.current = null;
    setIsOpen(false);

    pending?.reject(new Error('Reauthentication cancelled.'));
  }, []);

  return (
    <ReauthenticationContext.Provider value={{ request }}>
      {children}

      <ReauthenticationDialog isOpen={isOpen} onSuccess={handleSuccess} onCancel={handleCancel} />
    </ReauthenticationContext.Provider>
  );
}
