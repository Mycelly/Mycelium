import { useTheme } from '../../theme';
import { PixelSettings } from '../../ui/pixel/Settings';
import { SoftSettings } from '../../ui/soft/Settings';

export default function Settings() {
  return useTheme().design === 'pixel' ? <PixelSettings /> : <SoftSettings />;
}
