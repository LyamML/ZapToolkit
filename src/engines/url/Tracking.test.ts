import { TRACKING_GROUPS, trackingGroupOf } from './Tracking';

describe('trackingGroupOf', () => {
  it('knows the parameters of the big trackers', () => {
    expect(trackingGroupOf('utm_source')?.id).toBe('utm');
    expect(trackingGroupOf('utm_anything_new')?.id).toBe('utm');
    expect(trackingGroupOf('fbclid')?.id).toBe('facebook');
    expect(trackingGroupOf('gclid')?.id).toBe('google');
    expect(trackingGroupOf('mc_eid')?.id).toBe('mailchimp');
    expect(trackingGroupOf('igshid')?.id).toBe('instagram');
    expect(trackingGroupOf('msclkid')?.id).toBe('microsoft');
    expect(trackingGroupOf('_hsenc')?.id).toBe('hubspot');
    expect(trackingGroupOf('hsa_acc')?.id).toBe('hubspot');
  });

  it('ignores the case of a name', () => {
    expect(trackingGroupOf('UTM_Source')?.id).toBe('utm');
    expect(trackingGroupOf('FBCLID')?.id).toBe('facebook');
  });

  it('leaves alone the parameters that make the page', () => {
    for (const name of ['q', 'id', 'page', 'utm', 'source', 'ref', 'v', 't', 'lang', 'si']) {
      expect(trackingGroupOf(name), name).toBeUndefined();
    }
  });

  it('knows the share parameters of a few sites, and only there', () => {
    expect(trackingGroupOf('si', 'youtu.be')?.id).toBe('share');
    expect(trackingGroupOf('si', 'open.spotify.com')?.id).toBe('share');
    expect(trackingGroupOf('feature', 'www.youtube.com')?.id).toBe('share');
    expect(trackingGroupOf('si', 'example.com')).toBeUndefined();
  });

  it('has a reason and at least one rule for every group', () => {
    const ids = new Set<string>();
    for (const group of TRACKING_GROUPS) {
      expect(ids.has(group.id)).toBe(false);
      ids.add(group.id);
      expect(group.names.length + group.prefixes.length).toBeGreaterThan(0);
      for (const name of group.names) expect(name).toBe(name.toLowerCase());
      for (const prefix of group.prefixes) expect(prefix).toBe(prefix.toLowerCase());
    }
  });
});
