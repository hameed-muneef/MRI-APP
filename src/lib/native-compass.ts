// src/lib/native-compass.ts
import { registerPlugin } from '@capacitor/core';
import { isNativePlatform } from './device-location';

export interface NativeCompassHeading {
  heading: number;
  magneticHeading: number;
  pitch: number;
  roll: number;
  /** SensorManager.SENSOR_STATUS_*: 0 unreliable, 1 low, 2 medium, 3 high */
  accuracy?: number;
  /** تقدير المنصة لدقة الاتجاه بالراديان (values[4])، أو -1 إذا لم يوفّره المستشعر. */
  accuracyRad?: number;
}

interface NativeCompassPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  setDeclination(opts: { latitude: number; longitude: number; altitude?: number }): Promise<{ declination: number }>;
  start(): Promise<void>;
  stop(): Promise<void>;
  addListener(eventName: 'heading', cb: (data: NativeCompassHeading) => void): Promise<{ remove: () => Promise<void> }>;
}

export const NativeCompass = registerPlugin<NativeCompassPlugin>('NativeCompass');

export { isNativePlatform };
