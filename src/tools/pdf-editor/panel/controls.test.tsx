import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { NumberField } from './controls';

describe('NumberField', () => {
  function setup(value = 12) {
    const onChange = vi.fn();
    render(
      <NumberField label="Size" unit="pt" min={4} max={144} value={value} onChange={onChange} />,
    );
    return {
      onChange,
      field: screen.getByRole('textbox', { name: 'Size' }),
      user: userEvent.setup(),
    };
  }

  it('keeps what is typed as a draft until Enter', async () => {
    const { onChange, field, user } = setup();
    await user.clear(field);
    await user.type(field, '1');
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveValue('1');

    await user.type(field, '0.5{Enter}');
    expect(onChange).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledWith(10.5);
  });

  it('keeps the number when the field is left, within its limits', async () => {
    const { onChange, field, user } = setup();
    await user.clear(field);
    await user.type(field, '500');
    await user.tab();
    expect(onChange).toHaveBeenCalledWith(144);
  });

  it('forgets a draft that is not a number, or that Escape cancels', async () => {
    const { onChange, field, user } = setup();
    await user.clear(field);
    await user.type(field, 'abc');
    await user.tab();
    expect(onChange).not.toHaveBeenCalled();
    expect(field).toHaveValue('12');

    await user.clear(field);
    await user.type(field, '20{Escape}');
    expect(field).toHaveValue('12');
    expect(onChange).not.toHaveBeenCalled();
  });
});
