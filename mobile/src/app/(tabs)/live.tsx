import { useTheme } from '../../theme';
import { LiveScreen } from '../../ui/LiveScreen';
import { PixelLive } from '../../ui/pixel/Live';
import { SoftLive } from '../../ui/soft/Live';

export default function Live() {
  const d = useTheme().design;
  return d === 'soft' ? <SoftLive /> : d === 'pixel' ? <PixelLive /> : <LiveScreen />;
}
