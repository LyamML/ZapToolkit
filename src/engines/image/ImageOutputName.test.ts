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
});
