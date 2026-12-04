import { DEFS, KEYPAD_KEYS } from './parts/index.js';
import { buildNets, unoPinNumber } from './sketch.js';
import { polarityStatus } from './polarity.js';

const SEG_PIN_CH = { 0: 'g', 1: 'f', 3: 'a', 4: 'b', 5: 'e', 6: 'd', 8: 'c', 9: '.' };

const SENSOR_SPECS = {
    soil: { key: 'moisture', dry: 0.9, span: -0.6 },
    rain: { key: 'wetness', dry: 0.1, span: 0.8 },
    water: { key: 'level', dry: 0.1, span: 0.8 }
};

function sensorPercent(p) {
    const spec = SENSOR_SPECS[p.type];
    if (!spec) return 0;
    return Math.max(0, Math.min(100, Number(p.props[spec.key]) || 0));
}

function sensorVoltage(p, net) {
    const spec = SENSOR_SPECS[p.type];
    if (!spec || p._dead === true) return 0;
    const vcc = net.levels.get(net.find(`${p.id}:0`));
    if (!Number.isFinite(vcc)) return 0;
    const frac = Math.max(0, Math.min(1, spec.dry + spec.span * (sensorPercent(p) / 100)));
    return vcc * 5 * frac;
}

function toHex2(n) {
    return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

export function createSimHal({ state, sim, updatePinEdge, onSerialPrint, onSerialBegin, onRender }) {
    function netInfo() {
        const { find, groups } = buildNets(state.parts, state.wires, DEFS);
        const pinNets = new Map();
        const levels = new Map();
        const rails = new Map();
        const wiredUnoPins = new Set();
        const unoPinsByNet = new Map();
        const setLevel = (root, level) => {
            const prev = levels.get(root);
            if (prev == null || level > prev) levels.set(root, level);
        };
        const setRail = (root, level) => {
            const prev = rails.get(root);
            if (prev == null || level > prev) rails.set(root, level);
        };
        for (const uno of state.parts) {
            if (uno.type !== 'uno') continue;
            DEFS.uno.pins.forEach((pn, idx) => {
                const key = `${uno.id}:${idx}`;
                const root = find(key);
                if (pn.n === 'GND') { setLevel(root, 0); setRail(root, 0); }
                else if (pn.n === '5V' || pn.n === '3V3' || pn.n === 'VIN') { setLevel(root, 1); setRail(root, 1); }
                const num = unoPinNumber(pn.n);
                if (num == null) return;
                if (!unoPinsByNet.has(root)) unoPinsByNet.set(root, new Set());
                unoPinsByNet.get(root).add(num);
                const st = sim.pinStates.get(num);
                if (st) {
                    pinNets.set(root, st);
                    setLevel(root, Math.max(st.digital ? 1 : 0, Math.min(1, (st.pwm || 0) / 255)));
                }
                if (state.wires.some((w) => (w.a.p === uno.id && w.a.i === idx) || (w.b.p === uno.id && w.b.i === idx))) {
                    wiredUnoPins.add(num);
                }
            });
        }
        return { find, pinNets, wiredUnoPins, groups, levels, rails, unoPinsByNet };
    }

    function partPolarity(p, def, find, groups, levels) {
        const pol = def.polarity;
        if (!pol) return null;
        const rootOf = (idx) => find(`${p.id}:${idx}`);
        const connected = (idx) => (groups.get(rootOf(idx))?.length || 0) > 1 || levels.has(rootOf(idx));
        const levelOf = (idx) => levels.get(rootOf(idx));

        if (pol.common === 'cathode') {
            const commons = (pol.neg || []).filter(connected).map(levelOf).filter((v) => Number.isFinite(v));
            if (!commons.length) return { status: 'unknown' };
            return { status: commons.some((v) => v > 0.5) ? 'reverse' : 'ok' };
        }

        const pos = (pol.pos || []).filter(connected).map(levelOf).filter((v) => Number.isFinite(v));
        const neg = (pol.neg || []).filter(connected).map(levelOf).filter((v) => Number.isFinite(v));
        if (!pos.length || !neg.length) return { status: 'unknown' };
        return { status: polarityStatus(pos, neg) };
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

    function findPartPinOnPin(pinNum, type, pinIdx) {
        const { find } = netInfo();
        const targetRoots = new Set();
        for (const uno of state.parts) {
            if (uno.type !== 'uno') continue;
            DEFS.uno.pins.forEach((pn, idx) => {
                if (unoPinNumber(pn.n) === pinNum) targetRoots.add(find(`${uno.id}:${idx}`));
            });
        }
        for (const p of state.parts) {
            if (p.type !== type) continue;
            if (targetRoots.has(find(`${p.id}:${pinIdx}`))) return p;
        }
        return null;
    }

    function applyBuckSources(net) {
        const { find, levels, rails } = net;
        let changed = false;
        for (const p of state.parts) {
            if (p.type !== 'buck') continue;
            const inputP = levels.get(find(`${p.id}:0`));
            const inputN = levels.get(find(`${p.id}:1`));
            const outputP = find(`${p.id}:2`);
            const outputN = find(`${p.id}:3`);
            let on = false;
            if (Number.isFinite(inputP) && Number.isFinite(inputN) && inputP - inputN > 0.05 && outputP !== outputN) {
                const vin = (inputP - inputN) * 5;
                const vout = Math.max(0, Math.min(Number(p.props.vout) || 3.3, vin));
                if (vout > 0.05) {
                    const level = vout / 5;
                    const prevP = levels.get(outputP);
                    if (prevP == null || level > prevP) levels.set(outputP, level);
                    const prevN = levels.get(outputN);
                    if (prevN == null || 0 > prevN) levels.set(outputN, 0);
                    rails.set(outputP, 1);
                    if (rails.get(outputN) == null) rails.set(outputN, 0);
                    on = true;
                }
            }
            if (p._buckOn !== on) { p._buckOn = on; changed = true; }
        }
        return changed;
    }

    function applyCapacitors(net) {
        const { find, levels, pinNets, rails } = net;
        let changed = false;
        const changing = (st) => !!st && (st.freq > 0 || (st.pwm > 0 && st.pwm < 255));
        for (const p of state.parts) {
            if (p.type !== 'cap' && p.type !== 'cap-elec') continue;
            let pass = false;
            const def = DEFS[p.type];
            const pol = def?.polarity ? partPolarity(p, def, find, net.groups, levels) : null;
            if (p._dead !== true && pol?.status !== 'reverse') {
                const a = find(`${p.id}:0`);
                const b = find(`${p.id}:1`);
                if (a !== b) {
                    const sa = pinNets.get(a);
                    const sb = pinNets.get(b);
                    let from = -1;
                    let to = -1;
                    let st = null;
                    if (changing(sa) && !Number.isFinite(levels.get(b))) { from = a; to = b; st = sa; }
                    else if (changing(sb) && !Number.isFinite(levels.get(a))) { from = b; to = a; st = sb; }
                    if (from !== -1) {
                        const level = Math.max(0, Math.min(1, (st.pwm ?? (st.digital ? 255 : 0)) / 255));
                        if (level > 0.02) {
                            levels.set(to, level);
                            rails.set(to, level >= 0.5 ? 1 : 0);
                            pinNets.set(to, {
                                digital: level >= 0.5 ? 1 : 0,
                                pwm: Math.max(1, Math.round(level * 255)),
                                freq: st.freq || 0
                            });
                            pass = true;
                        }
                    }
                }
            }
            if (p._pass !== pass) { p._pass = pass; changed = true; }
        }
        return changed;
    }

    function applyTransformerSources(net) {
        const { find, levels, pinNets, rails } = net;
        let changed = false;
        for (const p of state.parts) {
            if (p.type !== 'transformer') continue;
            const p1 = find(`${p.id}:0`);
            const p2 = find(`${p.id}:1`);
            const s1 = find(`${p.id}:2`);
            const s2 = find(`${p.id}:3`);
            const st = pinNets.get(p1) || pinNets.get(p2);
            const pwm = st ? (st.pwm ?? (st.digital ? 255 : 0)) : 0;
            const freq = st?.freq || 0;
            const changing = !!st && (freq > 0 || (pwm > 0 && pwm < 255));
            let on = false;
            let short = false;
            if (changing && p1 !== p2 && s1 !== s2) {
                const ratio = Number(p.props.ratio) || 0.5;
                const level = Math.max(0, Math.min(1, (pwm / 255) * ratio));
                if (level > 0.01) {
                    if (Number.isFinite(levels.get(s1)) || (levels.get(s2) ?? 0) > 0.05) {
                        short = true;
                    } else {
                        levels.set(s1, level);
                        levels.set(s2, 0);
                        rails.set(s1, level >= 0.5 ? 1 : 0);
                        rails.set(s2, 0);
                        pinNets.set(s1, {
                            digital: level >= 0.5 ? 1 : 0,
                            pwm: Math.max(1, Math.round(level * 255)),
                            freq
                        });
                        on = true;
                    }
                }
            }
            if (p._acOn !== on) { p._acOn = on; changed = true; }
            if (p._short !== short) { p._short = short; changed = true; }
        }
        return changed;
    }

    function applyTransistors(net) {
        const { find, levels, pinNets, rails } = net;
        let changed = false;
        for (const p of state.parts) {
            if (p.type !== 'transistor') continue;
            const eRoot = find(`${p.id}:0`);
            const bRoot = find(`${p.id}:1`);
            const cRoot = find(`${p.id}:2`);
            const emitter = levels.get(eRoot);
            const base = levels.get(bRoot);
            const pnp = p.props.kind === 'pnp';
            let on = false;
            let short = false;
            if (Number.isFinite(emitter) && Number.isFinite(base)) {
                on = pnp ? (emitter - base > 0.12) : (base - emitter > 0.12);
            }
            if (on && cRoot === eRoot) {
                short = true;
                on = false;
            }
            if (on) {
                const collector = levels.get(cRoot);
                if (pnp ? (Number.isFinite(collector) && collector < emitter - 0.05) : (Number.isFinite(collector) && collector > emitter + 0.05)) {
                    short = true;
                    on = false;
                }
            }
            if (on) {
                const baseSt = pinNets.get(bRoot);
                const drive = pnp ? 255 : Math.max(1, Math.min(255, baseSt?.pwm ?? 255));
                levels.set(cRoot, emitter);
                rails.set(cRoot, emitter >= 0.5 ? 1 : 0);
                pinNets.set(cRoot, { digital: 1, pwm: drive, freq: baseSt?.freq || 0 });
            }
            if (p._on !== on) { p._on = on; changed = true; }
            if (p._short !== short) { p._short = short; changed = true; }
        }
        return changed;
    }

    function driveCircuitFromPins() {
        const net = netInfo();
        const { find, pinNets, groups, levels } = net;
        let changed = applyBuckSources(net);
        if (applyTransformerSources(net)) changed = true;
        if (applyCapacitors(net)) changed = true;
        if (applyTransistors(net)) changed = true;

        for (const p of state.parts) {
            const def = DEFS[p.type];
            if (!def || def.isBoard || p.type === 'uno') continue;
            const pol = partPolarity(p, def, find, groups, levels);
            const reversed = pol?.status === 'reverse';
            if (p._rev !== reversed) { p._rev = reversed; changed = true; }
            const dead = (p.type === 'cap' || p.type === 'cap-elec')
                ? pol?.status === 'reverse'
                : (!!pol && pol.status !== 'ok');
            if (p._dead !== dead) { p._dead = dead; changed = true; }

            if (p.type === 'cap' || p.type === 'cap-elec') {
                const a = levels.get(find(`${p.id}:0`));
                const b = levels.get(find(`${p.id}:1`));
                const charge = (!dead && Number.isFinite(a) && Number.isFinite(b)) ? Math.abs(a - b) : 0;
                if (p._charge !== charge) { p._charge = charge; changed = true; }
                continue;
            }

            if (p.type === 'rgb') {
                const r = pinNets.get(find(`${p.id}:0`))?.pwm || 0;
                const g = pinNets.get(find(`${p.id}:2`))?.pwm || 0;
                const b = pinNets.get(find(`${p.id}:3`))?.pwm || 0;
                const hasSignal = pinNets.has(find(`${p.id}:0`)) || pinNets.has(find(`${p.id}:2`)) || pinNets.has(find(`${p.id}:3`));
                if (hasSignal || dead) {
                    const nextCol = dead ? '#dfe4ec' : ((r + g + b) > 0 ? `#${toHex2(r)}${toHex2(g)}${toHex2(b)}` : '#dfe4ec');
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
                if (pol.status !== 'ok') segs = '';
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
                const glow = !dead && !!(activeSt && (activeSt.digital || activeSt.pwm > 0));
                const bright = (!dead && activeSt) ? (activeSt.pwm > 0 ? activeSt.pwm / 255 : (activeSt.digital ? 1 : 0)) : 0;
                if (p.props.glow !== glow || p.brightness !== bright) {
                    p.props.glow = glow;
                    p.brightness = bright;
                    changed = true;
                }
            } else if (p.type === 'relay') {
                const on = !dead && !!(activeSt && activeSt.digital);
                if (p.props.on !== on) { p.props.on = on; changed = true; }
            } else if (p.type === 'buzzer') {
                const on = !dead && !!(activeSt && (activeSt.freq > 0 || activeSt.digital));
                const freq = activeSt?.freq || p.props.freq;
                if (p.props.on !== on || p.props.freq !== freq) {
                    p.props.on = on;
                    p.props.freq = freq;
                    changed = true;
                }
            } else if (p.type === 'servo' && !dead && activeSt && activeSt.pwm >= 0 && activeSt.pwm !== undefined) {
                const ang = Math.round((Math.max(0, Math.min(255, activeSt.pwm)) / 255) * 180);
                if (p.props.angle !== ang) { p.props.angle = ang; changed = true; }
            } else if (p.type === 'speaker') {
                const a = levels.get(find(`${p.id}:0`));
                const b = levels.get(find(`${p.id}:1`));
                const complete = Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) > 1e-6;
                const on = complete && !!(activeSt && (activeSt.freq > 0 || activeSt.digital || activeSt.pwm > 0));
                const freq = activeSt?.freq || p.props.freq;
                if (p.props.on !== on || p.props.freq !== freq) {
                    p.props.on = on;
                    p.props.freq = freq;
                    changed = true;
                }
            } else if (p.type === 'motor') {
                const a = levels.get(find(`${p.id}:0`));
                const b = levels.get(find(`${p.id}:1`));
                let on = false;
                let dir = p.props.dir || 1;
                let speed = 0;
                if (Number.isFinite(a) && Number.isFinite(b)) {
                    const diff = a - b;
                    if (Math.abs(diff) > 1e-6) {
                        on = true;
                        dir = diff > 0 ? 1 : -1;
                        speed = Math.round(Math.min(1, Math.abs(diff)) * 100);
                    }
                }
                if (p.props.on !== on || p.props.dir !== dir || p.props.speed !== speed) {
                    p.props.on = on;
                    p.props.dir = dir;
                    p.props.speed = speed;
                    changed = true;
                }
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

        if (changed || sim._topo !== state._topo) {
            sim._topo = state._topo;
            driveCircuitFromPins();
        }
    }

    function getUiInputSnapshot() {
        const digital = new Array(14).fill(null);
        for (let pin = 0; pin < 14; pin++) {
            const btn = findPartOnPin(pin, 'button');
            if (btn) {
                const down = !!(btn.pressed || btn.props.latched);
                digital[pin] = down ? 0.0 : null;
            }
            const joy = findPartPinOnPin(pin, 'joystick', 4);
            if (joy && joy._dead !== true && joy.props.pressed) digital[pin] = 0.0;
            for (const type of ['soil', 'rain', 'water']) {
                const sens = findPartPinOnPin(pin, type, 2);
                if (!sens || sens._dead === true) continue;
                const threshold = Number(sens.props.threshold ?? 50);
                digital[pin] = sensorPercent(sens) >= threshold ? 0 : 1;
            }
        }

        const net = netInfo();
        applyBuckSources(net);
        applyTransformerSources(net);
        applyCapacitors(net);
        applyTransistors(net);

        // A slide switch connects COM to one throw. Drive the wired pin with the
        // level on COM, so INPUT_PULLUP sketches see a real closed/open contact.
        for (const p of state.parts) {
            let liveIdx = null;
            if (p.type === 'switch') liveIdx = p.props.closed ? 1 : 2;
            else if (p.type === 'switch3') {
                if (p.props.pos === 'left') liveIdx = 1;
                else if (p.props.pos === 'right') liveIdx = 2;
            } else continue;
            if (liveIdx == null) continue;
            const comLevel = net.rails.get(net.find(`${p.id}:0`));
            if (comLevel == null) continue;
            const pins = net.unoPinsByNet.get(net.find(`${p.id}:${liveIdx}`));
            if (!pins) continue;
            for (const pin of pins) if (pin < 14) digital[pin] = comLevel;
        }

        // Reproduce a 4x4 matrix scan: when a row is driven low, the pressed
        // key pulls its column low. The sketch still does the actual scanning.
        for (const p of state.parts) {
            if (p.type !== 'keypad' || !p.props.key) continue;
            const ki = KEYPAD_KEYS.indexOf(String(p.props.key));
            if (ki < 0) continue;
            const row = Math.floor(ki / 4);
            const col = ki % 4;
            const rowPins = net.unoPinsByNet.get(net.find(`${p.id}:${row}`));
            const colPins = net.unoPinsByNet.get(net.find(`${p.id}:${4 + col}`));
            if (!rowPins || !colPins) continue;
            let level = null;
            for (const pin of rowPins) {
                if (pin >= 14) continue;
                const st = sim.pinStates.get(pin);
                if (!st) continue;
                if (st.digital === 0) { level = 0; break; }
                if (st.digital === 1) level = 1;
            }
            if (level == null) continue;
            for (const pin of colPins) if (pin < 14) digital[pin] = level;
        }

        const analog = new Float32Array(6).fill(0);
        for (let ch = 0; ch < 6; ch++) {
            const pinNum = 14 + ch;
            const pot = findPartOnPin(pinNum, 'pot', 1);
            if (pot) {
                analog[ch] = (Math.max(0, Math.min(100, Number(pot.props.pos) || 0)) / 100) * 5.0;
                continue;
            }
            const jx = findPartPinOnPin(pinNum, 'joystick', 2);
            if (jx && jx._dead !== true) {
                analog[ch] = (Math.max(0, Math.min(100, Number(jx.props.x) || 0)) / 100) * 5.0;
                continue;
            }
            const jy = findPartPinOnPin(pinNum, 'joystick', 3);
            if (jy && jy._dead !== true) {
                analog[ch] = (Math.max(0, Math.min(100, Number(jy.props.y) || 0)) / 100) * 5.0;
                continue;
            }
            let sensorHit = false;
            for (const type of ['soil', 'rain', 'water']) {
                const sens = findPartPinOnPin(pinNum, type, 3);
                if (!sens || sens._dead === true) continue;
                analog[ch] = sensorVoltage(sens, net);
                sensorHit = true;
                break;
            }
            if (sensorHit) continue;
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