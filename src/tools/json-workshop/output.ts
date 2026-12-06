import type { JsonOutputKind } from '../../engines/json/JsonOutputName';
import type { WorkshopState } from './JsonWorkshopSession';

/** What "Copy" and "Save" take on each tab: the document, or what the tab made of it. */
export function outputOf(state: WorkshopState): { text: string; kind: JsonOutputKind } | undefined {
  const document =
    state.text.trim() === '' ? undefined : { text: state.text, kind: 'document' as const };
  switch (state.tab) {
    case 'query': {
      const result = state.query.failure === undefined ? state.query.result : undefined;
      return result === undefined ? undefined : { text: result.text, kind: 'query' };
    }
    case 'typescript': {
      const result = state.typescript.result;
      return result === undefined ? undefined : { text: result.code, kind: 'typescript' };
    }
    case 'schema':
      if (state.settings.schemaMode === 'create') {
        const result = state.schemaOut.result;
        return result === undefined ? undefined : { text: result.code, kind: 'schema' };
      }
      if (state.settings.schemaMode === 'example') {
        const result = state.sample.failure === undefined ? state.sample.result : undefined;
        return result === undefined ? undefined : { text: result.text, kind: 'example' };
      }
      return document;
    default:
      return document;
  }
}
