import { useTheme } from '../../theme';
import { LiveScreen } from '../../ui/LiveScreen';
import { SoftLive } from '../../ui/soft/Live';

export default function Live() {
  return useTheme().design === 'soft' ? <SoftLive /> : <LiveScreen />;
}
