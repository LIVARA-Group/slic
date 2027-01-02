import { useQuery } from '@tanstack/react-query';
import { settingsPhrasesQueryOptions } from '@/features/settings-queries';

export function useRecoveryPhrases() {
  const query = useQuery(settingsPhrasesQueryOptions);

  const phrases = query.data ?? [];

  return {
    ...query,
    phrases,
    hasRecoveryPhrase: phrases.length > 0,
    confirmedPhrases: phrases.filter((phrase) => phrase.confirmedAt !== null),
    pendingPhrases: phrases.filter((phrase) => phrase.confirmedAt === null),
  };
}
