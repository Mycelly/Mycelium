import { useTheme } from '../../theme';
import { PixelSettings } from '../../ui/pixel/Settings';
import { SettingsScreen } from '../../ui/Settings';
import { SoftSettings } from '../../ui/soft/Settings';

export default function Settings() {
  const d = useTheme().design;
  return d === 'soft' ? <SoftSettings /> : d === 'pixel' ? <PixelSettings /> : <SettingsScreen />;
}
