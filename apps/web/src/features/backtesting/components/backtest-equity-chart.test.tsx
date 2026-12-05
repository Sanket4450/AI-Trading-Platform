import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BacktestEquityChart } from './backtest-equity-chart';

describe('BacktestEquityChart', () => {
  it('shows the empty state without inventing a curve', () => {
    render(<BacktestEquityChart points={[]} />);

    expect(
      screen.getByText('No equity points have been stored for this window yet.'),
    ).toBeInTheDocument();
  });
});
