import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/syne/700.css';
import '@fontsource/syne/800.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/home.css';
import './styles/category.css';
import './styles/settings.css';
import './styles/organizer.css';
import './styles/qr-codes.css';
import './styles/passwords.css';
import './styles/unique-ids.css';
import './styles/jwt.css';
import './styles/hashes.css';
import './styles/http-status.css';
import './styles/case-converter.css';
import './styles/semver.css';
import './styles/cron-helper.css';
import './styles/diff.css';
import './styles/number-bases.css';
import './styles/regex-tester.css';
import './styles/ip-calculator.css';
import './styles/character-inspector.css';
import './styles/image-optimizer.css';
import './styles/image-symmetry.css';
import './styles/json-workshop.css';
import './styles/type-converter.css';
import './styles/data-formats.css';
import './styles/date-converter.css';
import './styles/time-zones.css';
import './styles/date-time-picker.css';
import './styles/encoder.css';
import './styles/csv-workshop.css';
import './styles/pdf-editor.css';
import './styles/pdf-redact.css';
import './styles/unit-converter.css';
import './styles/url-workshop.css';
import './styles/text-analysis.css';
import './styles/text-cleaner.css';
import './styles/color-contrast.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { LocalePreference } from './app/i18n/LocalePreference';
import { ThemePreference } from './app/theme/ThemePreference';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  throw new Error('Missing #root element in index.html');
}

// Before the first paint, so a saved dark theme does not flash light.
ThemePreference.forBrowser().apply(document.documentElement);
LocalePreference.forBrowser().apply(document.documentElement);

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
