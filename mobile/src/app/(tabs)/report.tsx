import { useTheme } from '../../theme';
import { ReportScreen } from '../../ui/ReportScreen';
import { SoftApps } from '../../ui/soft/Apps';

export default function Apps() {
  return useTheme().design === 'soft' ? <SoftApps /> : <ReportScreen />;
}
