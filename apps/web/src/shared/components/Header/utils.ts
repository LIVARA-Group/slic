import type { NavigationItem } from './navigation.types';

export const isAvailable = (item: NavigationItem) => Boolean(item.to || item.href);
