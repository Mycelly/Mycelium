import { useTheme } from '../../theme';
import { PixelApps } from '../../ui/pixel/Apps';
import { SoftApps } from '../../ui/soft/Apps';

export default function Apps() {
  return useTheme().design === 'pixel' ? <PixelApps /> : <SoftApps />;
}
