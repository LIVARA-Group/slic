import { type ValidateVerifyTokenResponse, validateVerifyTokenResponseSchema } from '@repo/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from '../../api';

export const validateVerifyTokenQueryOptions = (token: string) =>
  queryOptions({
    queryKey: ['auth', 'email-verification', 'token', token],

    queryFn: (): Promise<ValidateVerifyTokenResponse> =>
      api.validated(`/auth/email-verification/${token}`, validateVerifyTokenResponseSchema),

    retry: false,
    enabled: token.length > 0,
  });
