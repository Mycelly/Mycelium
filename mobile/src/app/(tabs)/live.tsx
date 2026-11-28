import { useTheme } from '../../theme';
import { PixelLive } from '../../ui/pixel/Live';
import { SoftLive } from '../../ui/soft/Live';

export default function Live() {
  return useTheme().design === 'pixel' ? <PixelLive /> : <SoftLive />;
}
