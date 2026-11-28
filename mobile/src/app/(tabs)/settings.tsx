import { useTheme } from '../../theme';
import { SettingsScreen } from '../../ui/Settings';
import { SoftSettings } from '../../ui/soft/Settings';

export default function Settings() {
  return useTheme().design === 'soft' ? <SoftSettings /> : <SettingsScreen />;
}
