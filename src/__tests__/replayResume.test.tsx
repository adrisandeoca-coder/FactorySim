import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ReplayController } from '../components/dashboards/ReplayController';
import { useLiveSimulationStore } from '../stores/liveSimulationStore';
import { useSimulationStore } from '../stores/simulationStore';

const event = (time: number) => ({ type: 'sink_exit', entity_id: 'Sink', time, details: { product_id: `p${time}` } });

describe('replay after a layout change', () => {
  afterEach(() => { cleanup(); useLiveSimulationStore.getState().stopReplay(); });

  it('carries on where it was, without counting parts twice', async () => {
    const events = [100, 200, 300, 400, 500, 600].map(event);
    useSimulationStore.setState({ lastResult: { events } as never });
    useLiveSimulationStore.getState().startReplay(28800);
    useLiveSimulationStore.setState({ replayTime: 450, replaySpeed: 1, completedProducts: 4 });
    render(<ReplayController />);
    await new Promise((r) => setTimeout(r, 200));
    const s = useLiveSimulationStore.getState();
    expect(s.replayTime).toBeGreaterThanOrEqual(450);
    expect(s.replayTime).toBeLessThan(460);
    expect(s.completedProducts).toBe(4);
  });
});
