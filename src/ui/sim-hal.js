import { DEFS } from './parts/index.js';
import { buildNets, unoPinNumber } from './sketch.js';

const SEG_PIN_CH = { 0: 'g', 1: 'f', 3: 'a', 4: 'b', 5: 'e', 6: 'd', 8: 'c', 9: '.' };

function toHex2(n) {
    return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

export function createSimHal({ state, sim, updatePinEdge, onSerialPrint, onSerialBegin, onRender }) {
    function netInfo() {
        const { find } = buildNets(state.parts, state.wires, DEFS);
        const pinNets = new Map();
        const wiredUnoPins = new Set();
        for (const uno of state.parts) {
            if (uno.type !== 'uno') continue;
            DEFS.uno.pins.forEach((pn, idx) => {
                const num = unoPinNumber(pn.n);
                if (num == null) return;
                const key = `${uno.id}:${idx}`;
                const root = find(key);
                const st = sim.pinStates.get(num);
                if (st) pinNets.set(root, st);
                if (state.wires.some((w) => (w.a.p === uno.id && w.a.i === idx) || (w.b.p === uno.id && w.b.i === idx))) {
                    wiredUnoPins.add(num);
                }
            });
        }
        return { find, pinNets, wiredUnoPins };
    }

    function findPartOnPin(pinNum, type, preferPinIdx = null) {
        const { find, wiredUnoPins } = netInfo();
        const targetRoots = new Set();
        for (const uno of state.parts) {
            if (uno.type !== 'uno') continue;
            DEFS.uno.pins.forEach((pn, idx) => {
                if (unoPinNumber(pn.n) === pinNum) targetRoots.add(find(`${uno.id}:${idx}`));
            });
        }
        for (const p of state.parts) {
            if (p.type !== type) continue;
            const def = DEFS[type];
            if (preferPinIdx != null && targetRoots.has(find(`${p.id}:${preferPinIdx}`))) return p;
            for (let i = 0; i < def.pins.length; i++) {
                if (targetRoots.has(find(`${p.id}:${i}`))) return p;
            }
        }
        return !wiredUnoPins.has(pinNum) ? (state.parts.find((p) => p.type === type) || null) : null;
    }

    function driveCircuitFromPins() {
        const { find, pinNets } = netInfo();
        let changed = false;

        for (const p of state.parts) {
            const def = DEFS[p.type];
            if (!def || def.isBoard || p.type === 'uno') continue;

            if (p.type === 'rgb') {
                const r = pinNets.get(find(`${p.id}:0`))?.pwm || 0;
                const g = pinNets.get(find(`${p.id}:2`))?.pwm || 0;
                const b = pinNets.get(find(`${p.id}:3`))?.pwm || 0;
                const hasSignal = pinNets.has(find(`${p.id}:0`)) || pinNets.has(find(`${p.id}:2`)) || pinNets.has(find(`${p.id}:3`));
                if (hasSignal) {
                    const nextCol = (r + g + b) > 0 ? `#${toHex2(r)}${toHex2(g)}${toHex2(b)}` : '#dfe4ec';
                    if (p.props.color !== nextCol) { p.props.color = nextCol; changed = true; }
                }
                continue;
            }

            if (p.type === 'seg') {
                let segs = '';
                let anyWired = false;
                for (const [idxStr, ch] of Object.entries(SEG_PIN_CH)) {
                    const st = pinNets.get(find(`${p.id}:${idxStr}`));
                    if (st) {
                        anyWired = true;
                        if (st.digital || st.pwm > 10) segs += ch;
                    }
                }
                if (anyWired && p._liveSegs !== segs) { p._liveSegs = segs; changed = true; }
                continue;
            }

            let activeSt = null;
            for (let i = 0; i < def.pins.length; i++) {
                const st = pinNets.get(find(`${p.id}:${i}`));
                if (st && (st.digital || st.pwm > 0 || st.freq > 0)) {
                    activeSt = st;
                    break;
                }
            }
            if (p.type === 'led') {
                const glow = !!(activeSt && (activeSt.digital || activeSt.pwm > 0));
                const bright = activeSt ? (activeSt.pwm > 0 ? activeSt.pwm / 255 : (activeSt.digital ? 1 : 0)) : 0;
                if (p.props.glow !== glow || p.brightness !== bright) {
                    p.props.glow = glow;
                    p.brightness = bright;
                    changed = true;
                }
            } else if (p.type === 'relay') {
                const on = !!(activeSt && activeSt.digital);
                if (p.props.on !== on) { p.props.on = on; changed = true; }
            } else if (p.type === 'buzzer') {
                const on = !!(activeSt && (activeSt.freq > 0 || activeSt.digital));
                const freq = activeSt?.freq || p.props.freq;
                if (p.props.on !== on || p.props.freq !== freq) {
                    p.props.on = on;
                    p.props.freq = freq;
                    changed = true;
                }
            } else if (p.type === 'servo' && activeSt && activeSt.pwm >= 0 && activeSt.pwm !== undefined) {
                const ang = Math.round((Math.max(0, Math.min(255, activeSt.pwm)) / 255) * 180);
                if (p.props.angle !== ang) { p.props.angle = ang; changed = true; }
            }
        }
        if (changed && onRender) onRender();
    }

    function applyWorkerTelemetry(msg) {
        if (!msg) return;

        if (msg.baudRate && msg.baudRate !== sim.serialBaud) {
            onSerialBegin(msg.baudRate);
        }

        if (Array.isArray(msg.serialBytes) && msg.serialBytes.length > 0) {
            const text = String.fromCharCode(...msg.serialBytes);
            for (const line of text.split(/\r?\n/)) {
                if (line.length > 0) onSerialPrint(line, true);
            }
        }

        let changed = false;
        if (msg.pins) {
            for (const [pinStr, pInfo] of Object.entries(msg.pins)) {
                const pin = Number(pinStr);
                const cur = sim.pinStates.get(pin) || { mode: 'OUTPUT', digital: 0, pwm: 0, freq: 0, lastEdgeMs: 0, estFreq: 0 };
                const nextDigital = pInfo.logicLevel ? 1 : 0;
                const pwmInfo = msg.pwmMetrics?.[pin];
                const nextPwm = pwmInfo && pwmInfo.frequencyHz > 0
                    ? Math.round((pwmInfo.dutyCycle / 100) * 255)
                    : (nextDigital ? 255 : 0);

                if (cur.digital !== nextDigital || cur.pwm !== nextPwm) {
                    updatePinEdge(cur, nextDigital);
                    cur.digital = nextDigital;
                    cur.pwm = nextPwm;
                    if (pwmInfo?.frequencyHz > 0) cur.estFreq = Math.round(pwmInfo.frequencyHz);
                    sim.lastActivePin = pin;
                    sim.pinStates.set(pin, cur);
                    changed = true;
                }
            }
        }

        if (changed) driveCircuitFromPins();
    }

    function getUiInputSnapshot() {
        const digital = new Array(14).fill(null);
        for (let pin = 0; pin < 14; pin++) {
            const btn = findPartOnPin(pin, 'button');
            if (btn) {
                const down = !!(btn.pressed || btn.props.latched);
                digital[pin] = down ? 0.0 : null;
            }
        }

        const analog = new Float32Array(6).fill(0);
        for (let ch = 0; ch < 6; ch++) {
            const pinNum = 14 + ch;
            const pot = findPartOnPin(pinNum, 'pot', 1);
            if (pot) {
                analog[ch] = (Math.max(0, Math.min(100, Number(pot.props.pos) || 0)) / 100) * 5.0;
                continue;
            }
            const ldr = findPartOnPin(pinNum, 'ldr');
            if (ldr) {
                analog[ch] = (Math.max(0, Math.min(100, Number(ldr.props.light) || 0)) / 100) * 5.0;
            }
        }

        return { digital, analog };
    }

    return {
        driveCircuitFromPins,
        applyWorkerTelemetry,
        getUiInputSnapshot
    };
}