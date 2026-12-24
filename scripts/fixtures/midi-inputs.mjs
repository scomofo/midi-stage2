// Passed to Playwright's addInitScript. Only the Web MIDI boundary is simulated.
export function installMidiInputs() {
  class MidiTarget extends EventTarget {
    listeners = new Set();
    addEventListener(type, listener) {
      super.addEventListener(type, listener);
      this.listeners.add(listener);
    }
    removeEventListener(type, listener) {
      super.removeEventListener(type, listener);
      this.listeners.delete(listener);
    }
  }
  const access = new MidiTarget();
  access.inputs = new Map();
  for (const [id, name] of [['qa-keys', 'Rehearsal keyboard'], ['qa-spare', 'Spare keyboard']]) {
    const input = Object.assign(new MidiTarget(), { id, name, manufacturer: 'MIDI Stage QA', state: 'connected' });
    access.inputs.set(id, input);
  }
  const fake = window.fakeMidi = {
    requests: 0,
    listeners: () => [access, ...access.inputs.values()].map(target => target.listeners.size),
    send(id, channel, note, velocity = 100) {
      const event = new Event('midimessage');
      Object.defineProperty(event, 'data', { value: new Uint8Array([0x90 | (channel - 1), note, velocity]) });
      access.inputs.get(id).dispatchEvent(event);
    },
    disconnect(id) {
      access.inputs.get(id).state = 'disconnected';
      access.dispatchEvent(new Event('statechange'));
    },
    reconnect(id) {
      access.inputs.get(id).state = 'connected';
      access.dispatchEvent(new Event('statechange'));
    },
  };
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    value: async () => {
      fake.requests++;
      if (fake.permission) await fake.permission;
      return access;
    },
  });
}
