import { type MutationFunction, type UseMutationOptions, useMutation } from '@tanstack/react-query';
import { ApiError } from '@/api/api-error';
import { useReauthentication } from '@/shared/contexts/reauthentication.context';

type ProtectedMutationOptions<TData, TError, TVariables, TContext> = Omit<
  UseMutationOptions<TData, TError, TVariables, TContext>,
  'mutationFn'
> & {
  mutationFn: MutationFunction<TData, TVariables>;
};

export function useProtectedMutation<
  TData = unknown,
  TError = Error,
  TVariables = void,
  TContext = unknown,
>(options: ProtectedMutationOptions<TData, TError, TVariables, TContext>) {
  const { request } = useReauthentication();
  const mutationFn = options.mutationFn;

  const protectedMutationFn: MutationFunction<TData, TVariables> = async (variables, context) => {
    try {
      return await mutationFn(variables, context);
    } catch (error) {
      if (!(error instanceof ApiError) || !error.requiresReauthentication) {
        throw error;
      }

      await request();

      // Retry exactly once after successful reauthentication.
      return mutationFn(variables, context);
    }
  };

  return useMutation({
    ...options,
    mutationFn: protectedMutationFn,
  });
}
