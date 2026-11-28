import { useTheme } from '../../theme';
import { PixelApps } from '../../ui/pixel/Apps';
import { ReportScreen } from '../../ui/ReportScreen';
import { SoftApps } from '../../ui/soft/Apps';

export default function Apps() {
  const d = useTheme().design;
  return d === 'soft' ? <SoftApps /> : d === 'pixel' ? <PixelApps /> : <ReportScreen />;
}
