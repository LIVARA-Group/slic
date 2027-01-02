export type SessionDevice = 'desktop' | 'mobile' | 'tablet' | 'unknown';

export type SessionView = {
  id: string;
  name: string;
  device: SessionDevice;
  location: string;
  countryFlag: string;
  ipAddress: string;
  lastActive: string;
  current: boolean;
};
