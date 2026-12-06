import { ImageOutputName } from './ImageOutputName';

describe('ImageOutputName.for', () => {
  it('keeps the base name and takes the extension of the real format', () => {
    expect(ImageOutputName.for('plage-ete.jpg', 'webp', '')).toBe('plage-ete.webp');
    expect(ImageOutputName.for('scan.final.PNG', 'jpeg', '')).toBe('scan.final.jpg');
  });

  it('adds the suffix chosen before the extension', () => {
    expect(ImageOutputName.for('logo.png', 'png', '-web')).toBe('logo-web.png');
  });

  it('cleans up a trapped name: no path, no markup, no control character', () => {
    const name = ImageOutputName.for('../<img onerror=x>.png', 'png', '');

    expect(name).not.toMatch(/[/\\<>]/);
    expect(name.endsWith('.png')).toBe(true);
    expect(ImageOutputName.for('a\u0007b.gif', 'png', '/x')).toBe('a-b-x.png');
  });

  it('falls back on "image" when nothing is left of the name', () => {
    expect(ImageOutputName.for(' .png', 'png', '')).toBe('image.png');
    expect(ImageOutputName.for('...', 'avif', '')).toBe('image.avif');
  });

  it('never gives a name Windows keeps for a device', () => {
    expect(ImageOutputName.for('CON.jpg', 'png', '')).toBe('_CON.png');
    expect(ImageOutputName.for('nul.tar.gif', 'png', '')).toBe('_nul.tar.png');
    expect(ImageOutputName.for('com1.bmp', 'webp', '')).toBe('_com1.webp');
    expect(ImageOutputName.for('Lpt9.png', 'png', '')).toBe('_Lpt9.png');
    expect(ImageOutputName.for('con.png', 'png', '-web')).toBe('con-web.png');
    expect(ImageOutputName.for('console.png', 'png', '')).toBe('console.png');
  });

  it('removes the characters that reverse the reading direction', () => {
    expect(ImageOutputName.for('photo\u202egnp.exe.jpg', 'png', '')).toBe('photognp.exe.png');
    expect(ImageOutputName.for('a\u200fb\u2066c\u2069.png', 'png', '')).toBe('abc.png');
  });
});
