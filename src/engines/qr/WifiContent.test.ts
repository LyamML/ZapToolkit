import { WifiContent } from './WifiContent';
import type { WifiFields } from './WifiContent';

const base: WifiFields = { ssid: 'Maison', security: 'WPA', password: 'motdepasse', hidden: false };

function issuesOf(fields: Partial<WifiFields>): string[] {
  return new WifiContent({ ...base, ...fields }).validate().map((issue) => issue.code);
}

describe('WifiContent', () => {
  describe('encoding', () => {
    it('writes a WPA network', () => {
      expect(new WifiContent(base).toText()).toBe('WIFI:T:WPA;S:Maison;P:motdepasse;;');
    });

    it('writes a WEP network', () => {
      expect(new WifiContent({ ...base, security: 'WEP', password: 'abcde' }).toText()).toBe(
        'WIFI:T:WEP;S:Maison;P:abcde;;',
      );
    });

    it('writes an open network with nopass and no password, even if one was typed', () => {
      expect(new WifiContent({ ...base, security: 'none' }).toText()).toBe(
        'WIFI:T:nopass;S:Maison;;',
      );
    });

    it('adds H:true only for a hidden network', () => {
      expect(new WifiContent({ ...base, hidden: true }).toText()).toBe(
        'WIFI:T:WPA;S:Maison;P:motdepasse;H:true;;',
      );
    });

    it('escapes \\ ; , : and " in the network name and the password', () => {
      const content = new WifiContent({ ...base, ssid: 'a;b,c', password: 'p:w"d\\x;' });

      expect(content.toText()).toBe('WIFI:T:WPA;S:a\\;b\\,c;P:p\\:w\\"d\\\\x\\;;;');
    });

    it('has the wifi kind', () => {
      expect(new WifiContent(base).kind).toBe('wifi');
    });
  });

  describe('validation', () => {
    it('accepts a valid network', () => {
      expect(issuesOf({})).toEqual([]);
    });

    it('needs a network name of 1 to 32 UTF-8 bytes', () => {
      expect(issuesOf({ ssid: '' })).toEqual(['required']);
      expect(issuesOf({ ssid: 'a' })).toEqual([]);
      expect(issuesOf({ ssid: 'a'.repeat(32) })).toEqual([]);
      expect(issuesOf({ ssid: 'a'.repeat(33) })).toEqual(['ssid-length']);
      expect(issuesOf({ ssid: 'é'.repeat(16) })).toEqual([]);
      expect(issuesOf({ ssid: 'é'.repeat(17) })).toEqual(['ssid-length']);
    });

    it('needs a WPA password of 8 to 63 printable ASCII characters, or 64 hex digits', () => {
      expect(issuesOf({ password: '' })).toEqual(['required']);
      expect(issuesOf({ password: 'a'.repeat(7) })).toEqual(['wpa-password']);
      expect(issuesOf({ password: 'a'.repeat(8) })).toEqual([]);
      expect(issuesOf({ password: '~'.repeat(63) })).toEqual([]);
      expect(issuesOf({ password: 'a'.repeat(64) })).toEqual([]);
      expect(issuesOf({ password: 'g'.repeat(64) })).toEqual(['wpa-password']);
      expect(issuesOf({ password: 'motdepassé' })).toEqual(['wpa-password']);
    });

    it('needs a WEP key of 5 or 13 ASCII characters, or 10 or 26 hex digits', () => {
      const wep = (password: string): string[] => issuesOf({ security: 'WEP', password });

      expect(wep('abcde')).toEqual([]);
      expect(wep('abcdefghijklm')).toEqual([]);
      expect(wep('0123456789')).toEqual([]);
      expect(wep('0123456789abcdef0123456789')).toEqual([]);
      expect(wep('abcdef')).toEqual(['wep-password']);
      expect(wep('012345678g')).toEqual(['wep-password']);
      expect(wep('')).toEqual(['required']);
    });

    it('ignores the password of an open network', () => {
      expect(issuesOf({ security: 'none', password: 'x' })).toEqual([]);
    });

    it('names the faulty fields', () => {
      const issues = new WifiContent({ ...base, ssid: '', password: 'short' }).validate();

      expect(issues).toEqual([
        { field: 'ssid', code: 'required' },
        { field: 'password', code: 'wpa-password' },
      ]);
    });
  });

  describe('parsing', () => {
    it('reads back what it writes, escapes included', () => {
      const content = new WifiContent({
        ssid: 'a;b,c:"d\\',
        security: 'WPA',
        password: 'p;w,d:"x\\y',
        hidden: true,
      });

      expect(WifiContent.parse(content.toText())).toEqual(content);
    });

    it('reads an open network', () => {
      expect(WifiContent.parse('WIFI:T:nopass;S:Café;;')).toEqual(
        new WifiContent({ ssid: 'Café', security: 'none', password: '', hidden: false }),
      );
    });

    it('accepts fields in any order, any case of prefix, and WPA2, WPA3 or SAE as WPA', () => {
      expect(WifiContent.parse('wifi:S:Net;P:12345678;T:SAE;H:TRUE;;')).toEqual(
        new WifiContent({ ssid: 'Net', security: 'WPA', password: '12345678', hidden: true }),
      );
      expect(WifiContent.parse('WIFI:T:WPA2;S:Net;P:12345678;;')?.security).toBe('WPA');
      expect(WifiContent.parse('WIFI:T:WEP;S:Net;P:abcde;;')?.security).toBe('WEP');
    });

    it('treats a missing type as an open network', () => {
      expect(WifiContent.parse('WIFI:S:Net;;')?.security).toBe('none');
    });

    it('gives nothing back without a network name or without the prefix', () => {
      expect(WifiContent.parse('WIFI:T:WPA;P:12345678;;')).toBeUndefined();
      expect(WifiContent.parse('WIFI:T:WPA;S:;P:12345678;;')).toBeUndefined();
      expect(WifiContent.parse('S:Net;;')).toBeUndefined();
    });

    it('skips fields without a colon', () => {
      expect(WifiContent.parse('WIFI:junk;S:Net;;')?.ssid).toBe('Net');
    });
  });
});
