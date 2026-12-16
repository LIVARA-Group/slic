import { Monitor, Smartphone, Tablet } from 'lucide-react';
import type { SessionDevice } from '../lib/types';

interface Props {
  device: SessionDevice;
}

export function DeviceIcon({ device }: Props) {
  switch (device) {
    case 'desktop':
      return <Monitor size={18} />;

    case 'mobile':
      return <Smartphone size={18} />;

    case 'tablet':
      return <Tablet size={18} />;

    case 'unknown':
      return <Monitor size={18} />;

    default:
      return <Monitor size={18} />;
  }
}
