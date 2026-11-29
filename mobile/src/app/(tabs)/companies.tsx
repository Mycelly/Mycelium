import { DetailedCompanies } from '../../ui/detailed/Companies';
import { usePrefs } from '../../ui/prefs';
import { ProDomains } from '../../ui/pro/Domains';

export default function Companies() {
  return usePrefs().view === 'pro' ? <ProDomains /> : <DetailedCompanies />;
}
