export type TrackingGroupId =
  | 'utm'
  | 'google'
  | 'facebook'
  | 'instagram'
  | 'microsoft'
  | 'twitter'
  | 'tiktok'
  | 'linkedin'
  | 'yandex'
  | 'mailchimp'
  | 'hubspot'
  | 'marketo'
  | 'matomo'
  | 'email'
  | 'share';

/** A family of parameters that follow people around, and are no part of the page. */
export interface TrackingGroup {
  readonly id: TrackingGroupId;
  /** Whole names, in lower case. */
  readonly names: readonly string[];
  /** Everything that starts with one of these, in lower case. */
  readonly prefixes: readonly string[];
  /** Only on these sites (and their subdomains), when the name means something elsewhere. */
  readonly hosts?: readonly string[];
}

/**
 * The documented list of what the cleaner removes. Only names that are tracking and almost
 * never part of the page: « ref », « id » or « source » are left alone.
 */
export const TRACKING_GROUPS: readonly TrackingGroup[] = [
  {
    id: 'utm',
    names: [],
    prefixes: ['utm_'],
  },
  {
    id: 'google',
    names: [
      'gclid',
      'gclsrc',
      'dclid',
      'gbraid',
      'wbraid',
      'gad_source',
      'gad_campaignid',
      '_ga',
      '_gl',
    ],
    prefixes: ['_ga_'],
  },
  {
    id: 'facebook',
    names: ['fbclid', 'fb_action_ids', 'fb_action_types', 'fb_source', 'fb_ref'],
    prefixes: [],
  },
  { id: 'instagram', names: ['igshid', 'igsh'], prefixes: [] },
  { id: 'microsoft', names: ['msclkid'], prefixes: [] },
  { id: 'twitter', names: ['twclid'], prefixes: [] },
  { id: 'tiktok', names: ['ttclid'], prefixes: [] },
  { id: 'linkedin', names: ['li_fat_id', 'trk', 'trkinfo', 'lipi', 'licu'], prefixes: [] },
  { id: 'yandex', names: ['yclid', '_openstat'], prefixes: [] },
  { id: 'mailchimp', names: ['mc_eid', 'mc_cid'], prefixes: [] },
  {
    id: 'hubspot',
    names: ['_hsenc', '_hsmi', '__hssc', '__hstc', '__hsfp', 'hsctatracking'],
    prefixes: ['hsa_'],
  },
  { id: 'marketo', names: ['mkt_tok'], prefixes: [] },
  { id: 'matomo', names: [], prefixes: ['pk_', 'mtm_', 'matomo_'] },
  {
    id: 'email',
    names: [
      'vero_id',
      'vero_conv',
      'ml_subscriber',
      'ml_subscriber_hash',
      'oly_enc_id',
      'oly_anon_id',
      'rb_clickid',
      '_kx',
      'wickedid',
    ],
    prefixes: [],
  },
  {
    id: 'share',
    names: ['si', 'feature'],
    prefixes: [],
    hosts: ['youtube.com', 'youtu.be', 'spotify.com', 'music.youtube.com'],
  },
];

function onHost(host: string, hosts: readonly string[]): boolean {
  const lower = host.toLowerCase();
  return hosts.some((site) => lower === site || lower.endsWith(`.${site}`));
}

/** The group a parameter belongs to, on the site it is found on; none when it is no tracker. */
export function trackingGroupOf(name: string, host = ''): TrackingGroup | undefined {
  const lower = name.toLowerCase();
  return TRACKING_GROUPS.find((group) => {
    if (group.hosts !== undefined && !onHost(host, group.hosts)) return false;
    return group.names.includes(lower) || group.prefixes.some((prefix) => lower.startsWith(prefix));
  });
}
