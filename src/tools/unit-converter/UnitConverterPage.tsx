import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { presetState } from './aliases';
import { UnitConverter } from './UnitConverter';

/** Opens the converter on the category, pair and value of its address (spec 1). */
export default function UnitConverterPage({ alias }: ToolPageProps): React.JSX.Element {
  // A new address (another alias) starts the converter again on its own example.
  return <UnitConverter key={alias.path} initial={presetState(alias.preset)} />;
}
