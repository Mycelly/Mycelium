// "Take action": the company's own settings page, plus the iPhone setting that applies to every company.
// Rule (tested): no link may be on a tracker domain, or Block known trackers would refuse the page itself.

export interface CompanyAction {
  /** Short: fits one row on an iPhone. */
  label: string;
  /** Opens in Safari. */
  url?: string;
  /** Where to tap instead, when there is no web page for it. */
  steps?: string;
}

/** Shown for every company. Honest: it limits the advertising ID, it does not stop the lookups. */
export const IPHONE_TRACKING: CompanyAction = {
  label: 'Ask apps not to track (all)',
  steps: "iPhone Settings > Privacy & Security > Tracking: turn off Allow Apps to Request to Track. Apps then can't use the iPhone's advertising ID. The lookups shown in Mycelium can continue.",
};

/** For ad companies: the ad industry's opt-out app for many of them at once. */
export const APP_CHOICES: CompanyAction = { label: 'Opt out at many ad companies', url: 'https://youradchoices.com/appchoices' };

const YAHOO: CompanyAction[] = [{ label: 'Interest-based ads at Yahoo', url: 'https://legal.yahoo.com/us/en/yahoo/privacy/adinfo/index.html' }];

/** Company name as in trackers.json -> its own settings. Checked by hand on an iPhone before release. */
export const COMPANY_ACTIONS: Record<string, CompanyAction[]> = {
  Google: [
    { label: 'Personalised ads (My Ad Center)', url: 'https://myadcenter.google.com/' },
    { label: 'Pause Web & App Activity', url: 'https://myactivity.google.com/activitycontrols' },
  ],
  Meta: [
    { label: 'Ad preferences (Facebook, Instagram)', url: 'https://accountscenter.facebook.com/ad_preferences' },
    { label: 'Your activity off Meta', url: 'https://accountscenter.facebook.com/info_and_permissions/off_facebook_activity' },
  ],
  Microsoft: [{ label: 'Personalised ads at Microsoft', url: 'https://account.microsoft.com/privacy/ad-settings' }],
  X: [{ label: 'Ads preferences at X', url: 'https://x.com/settings/ads_preferences' }],
  LinkedIn: [{ label: 'Ad data settings at LinkedIn', url: 'https://www.linkedin.com/mypreferences/d/categories/ads' }],
  Pinterest: [{ label: 'Privacy settings at Pinterest', url: 'https://www.pinterest.com/settings/privacy' }],
  Yahoo: YAHOO,
  'Verizon Media': YAHOO,
  LiveRamp: [{ label: 'Opt out of LiveRamp', url: 'https://optout.liveramp.com/opt_out' }],
  ByteDance: [{ label: 'Personalised ads in TikTok', url: 'https://support.tiktok.com/en/account-and-privacy/personalized-ads-and-data/personalized-ads' }],
  Snap: [{ label: 'Ad preferences in Snapchat', steps: 'In Snapchat: your profile > Settings (gear) > Privacy Controls > Ads > Ad Preferences.' }],
};

/** The company's own actions first, AppChoices for ad companies, then the iPhone setting. */
export function actionsFor(company: string, category?: string | null): CompanyAction[] {
  return [...(COMPANY_ACTIONS[company] ?? []), ...(category === 'ads' ? [APP_CHOICES] : []), IPHONE_TRACKING];
}
