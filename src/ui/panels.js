import { DEFS, ORDER, WIRE_COLORS, KEYPAD_KEYS } from './parts/index.js';
import { RES_COL, bandsFromOhms, ohmsFromBands, formatOhms } from './parts/outputs-power.js';
import { esc } from './svg-utils.js';
import { pinInfo } from './geometry.js';
import { icon } from './icons.js';
import {
    DEFAULT_SKETCH,
    SKETCH_PRESETS,
    buildNets
} from './sketch.js';
import { LIBRARY_CATALOG, LIB_BY_ID } from './libraries.js';
import { createSimHal } from './sim-hal.js';
import { compileArduino } from './arduino-cc.js';
import { createCppEditor } from './monaco-cpp.js';

export const DEFAULT_LAYOUT = {
    leftW: 220,
    rightW: 300,
    leftCollapsed: false,
    rightCollapsed: false,
    dockHeight: 200,
    dockPinned: true,
    dockOpen: false,
    dockTools: [],
    activeDock: null
};

const DOCK_TOOLS = ['serial', 'scope', 'output', 'libs'];
const MIN_LEFT = 140;
const MAX_LEFT = 460;
const MIN_RIGHT = 220;
const MAX_RIGHT = 540;
const MIN_CANVAS = 240;

const BAND_DIGITS = ['k', 'n', 'r', 'o', 'y', 'g', 'e', 'v', 'a', 'w'];
const BAND_MULTS = ['s', 'd', 'k', 'n', 'r', 'o', 'y', 'g', 'e', 'v'];
const BAND_TOLS = ['d', 'n', 'r', 's'];

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, Math.round(v)));
}

function actionButton(iconName, label, action, className = 'btn') {
    return `<button type="button" class="${className}" data-act="${action}" aria-label="${label}" title="${label}">${icon(iconName)}</button>`;
}

function resistorUnit(ohms) {
    const n = Number(ohms) || 220;
    if (n >= 1e6) return { val: Number((n / 1e6).toPrecision(4)), mul: 1e6 };
    if (n >= 1e3) return { val: Number((n / 1e3).toPrecision(4)), mul: 1e3 };
    return { val: Number(n.toPrecision(4)), mul: 1 };
}

function bandOptions(keys, fmt) {
    return keys.map((k) => {
        const c = RES_COL[k];
        return `<option value="${k}">${c.name}${fmt ? ` (${fmt(c)})` : ''}</option>`;
    }).join('');
}

function resistorHTML(p) {
    const ohms = Number(p.props.ohms) || 220;
    const tol = p.props.tol || 'd';
    const codes = bandsFromOhms(ohms);
    const { val, mul } = resistorUnit(ohms);
    const presets = [100, 220, 330, 470, 1000, 4700, 10000, 100000, 1000000];
    return `<label>Resistance <span class="val" data-rlabel>${formatOhms(ohms)} ${RES_COL[tol]?.tol || '±5%'}</span></label>` +
        `<div class="res-row">` +
        `<input id="resVal" type="number" min="0.1" max="99000000" step="any" value="${val}" aria-label="Resistance value">` +
        `<select id="resUnit" aria-label="Resistance unit">` +
        `<option value="1"${mul === 1 ? ' selected' : ''}>Ω</option>` +
        `<option value="1000"${mul === 1000 ? ' selected' : ''}>kΩ</option>` +
        `<option value="1000000"${mul === 1000000 ? ' selected' : ''}>MΩ</option>` +
        `</select></div>` +
        `<label for="resPreset">Quick preset</label>` +
        `<select id="resPreset"><option value="">Custom (${formatOhms(ohms)})</option>` +
        presets.map((v) => `<option value="${v}"${Math.abs(v - ohms) < 0.01 ? ' selected' : ''}>${formatOhms(v)}</option>`).join('') +
        `</select>` +
        `<label>Color coding</label>` +
        `<div class="band-strip" aria-hidden="true">` +
        `<span class="band-chip" style="background:${RES_COL[codes[0]].hex}"></span>` +
        `<span class="band-chip" style="background:${RES_COL[codes[1]].hex}"></span>` +
        `<span class="band-chip" style="background:${RES_COL[codes[2]].hex}"></span>` +
        `<span class="band-chip gap" style="background:${(RES_COL[tol] || RES_COL.d).hex}"></span>` +
        `</div>` +
        `<div class="band-grid">` +
        `<div><label for="rb0">Band 1</label><select id="rb0" data-band="0">${bandOptions(BAND_DIGITS, (c) => c.d).replace(`value="${codes[0]}"`, `value="${codes[0]}" selected`)}</select></div>` +
        `<div><label for="rb1">Band 2</label><select id="rb1" data-band="1">${bandOptions(BAND_DIGITS, (c) => c.d).replace(`value="${codes[1]}"`, `value="${codes[1]}" selected`)}</select></div>` +
        `<div><label for="rb2">Multiplier</label><select id="rb2" data-band="2">${bandOptions(BAND_MULTS, (c) => `×${formatOhms(c.m).replace(' Ω', '')}`).replace(`value="${codes[2]}"`, `value="${codes[2]}" selected`)}</select></div>` +
        `<div><label for="rb3">Tolerance</label><select id="rb3" data-k="tol">${bandOptions(BAND_TOLS, (c) => c.tol).replace(`value="${tol}"`, `value="${tol}" selected`)}</select></div>` +
        `</div>`;
}

function fieldHTML(f, p) {
    const v = p.props[f.k];
    const id = `f_${f.k}`;
    if (f.t === 'resistor') return resistorHTML(p);
    if (f.t === 'keypad') {
        return `<label>${f.l} <span class="val">${v ? esc(v) : 'None'}</span></label>` +
            '<div class="kp-grid" role="group" aria-label="Keypad keys">' +
            KEYPAD_KEYS.map((k) => `<button type="button" class="kp-key" data-kp-key="${esc(k)}" aria-pressed="${String(v) === k}">${esc(k)}</button>`).join('') +
            `<button type="button" class="kp-key kp-none" data-kp-key="" aria-pressed="${!v}">Release key</button></div>`;
    }
    if (f.t === 'swatch') {
        const active = f.o.find((o) => o[1] === v);
        return `<label>${f.l} <span class="val">${active ? active[0] : ''}</span></label>` +
            `<div class="swatches">${f.o.map((o) => `<button type="button" class="sw" style="background:${o[1]}" data-sk="${f.k}" data-sv="${esc(o[1])}" title="${esc(o[0])}" aria-label="${esc(f.l)}: ${esc(o[0])}" aria-pressed="${o[1] === v}"></button>`).join('')}</div>`;
    }
    if (f.t === 'text') {
        return `<label for="${id}">${f.l}</label><input id="${id}" data-k="${f.k}" type="text" maxlength="${f.max || 16}" value="${esc(v)}" autocomplete="off">`;
    }
    if (f.t === 'select') {
        return `<label for="${id}">${f.l}</label><select id="${id}" data-k="${f.k}"${f.num ? ' data-num="1"' : ''}>${f.o.map((o) => `<option value="${esc(o[1])}"${String(o[1]) === String(v) ? ' selected' : ''}>${o[0]}</option>`).join('')}</select>`;
    }
    if (f.t === 'range') {
        return `<label for="${id}">${f.l} <span class="val" data-rval="${f.k}">${esc(v)}${f.unit || ''}</span></label><input id="${id}" data-k="${f.k}" data-unit="${esc(f.unit || '')}" type="range" min="${f.min}" max="${f.max}" step="1" value="${esc(v)}">`;
    }
    if (f.t === 'number') {
        return `<label for="${id}">${f.l}</label><input id="${id}" data-k="${f.k}" type="number" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${esc(v)}">`;
    }
    return `<label class="chk" for="${id}"><input id="${id}" data-k="${f.k}" type="checkbox"${v ? ' checked' : ''}> ${f.l}</label>`;
}

export function createPanels({ state, dom, storage, actions, renderer, onLayoutChange }) {
    const {
        appEl, paletteEl, propsEl, inspectorEl, inspectorTitleEl, inspectorCloseEl,
        resLeft, resRight, collapseLeft, collapseRight,
        reopenLeft, reopenRight, toggleLeft, toggleRight
    } = dom;

    const rightPanelEl = document.querySelector('.props');
    let layout = storage.loadPrefs(DEFAULT_LAYOUT);
    let inspectorHidden = false;
    let lastSelKey = '';

    const toolDockEl = document.getElementById('toolDock');
    const dockResizer = document.getElementById('dockResizer');
    const dockPinBtn = document.getElementById('dockPin');
    const dockCloseBtn = document.getElementById('dockClose');
    const dockTitleEl = document.getElementById('dockTitle');
    const dockLauncherEls = Object.fromEntries(
        [...document.querySelectorAll('.dock-launcher-btn')].map((el) => [el.getAttribute('data-dock-tool'), el])
    );
    const paneEls = {
        serial: document.getElementById('paneSerial'),
        scope: document.getElementById('paneScope'),
        output: document.getElementById('paneOutput'),
        libs: document.getElementById('paneLibs')
    };
    let openDockTools = new Set(
        Array.isArray(layout.dockTools) ? layout.dockTools.filter((name) => DOCK_TOOLS.includes(name)) : []
    );
    let activeDock = openDockTools.has(layout.activeDock) ? layout.activeDock : [...openDockTools][0] || null;
    let dockVisible = Boolean(layout.dockPinned !== false && layout.dockOpen && activeDock);
    layout.dockTools = [...openDockTools];
    layout.activeDock = activeDock;
    layout.dockPinned = layout.dockPinned !== false;
    layout.dockOpen = dockVisible;
    const libSearchEl = document.getElementById('libSearch');
    const libCatEl = document.getElementById('libCat');
    const libListEl = document.getElementById('libList');
    let installedLibs = storage.loadLocalLibs();

    const serialLog = document.getElementById('serialLog');
    const serialForm = document.getElementById('serialForm');
    const serialInput = document.getElementById('serialInput');
    const serialBaudEl = document.getElementById('serialBaud');
    const serialStatusEl = document.getElementById('serialStatus');
    const serialTime = document.getElementById('serialTime');
    const outputLog = document.getElementById('outputLog');
    const sketchEl = document.getElementById('sketch');
    const presetEl = document.getElementById('codePreset');
    const codeCompileBtn = document.getElementById('codeCompile');
    const codeRunBtn = document.getElementById('codeRun');
    const codeStopBtn = document.getElementById('codeStop');
    const codeStatusEl = document.getElementById('codeStatus');
    const scopeEl = document.getElementById('scope');
    const scopeSrc = document.getElementById('scopeSrc');
    const scopeRate = document.getElementById('scopeRate');
    const scopePauseBtn = document.getElementById('scopePause');
    const scopeStats = document.getElementById('scopeStats');
    const scopeHint = document.getElementById('scopeHint');

    let scopeRAF = 0;
    let scopePaused = false;
    let scopePhase = 0;
    const scopeData = [];
    let scopeText = '';

    const sim = {
        running: false,
        worker: null,
        syncTimer: 0,
        mode: 'idle',
        startedAt: 0,
        serialBaud: 0,
        lastActivePin: null,
        pinStates: new Map(),
        serialBuf: '',
        serialRx: []
    };
    let codeEditor = null;
    let lintTimer = 0;

    function clampLayout(next) {
        const totalW = appEl.clientWidth || window.innerWidth;
        const otherRight = next.rightCollapsed ? 0 : next.rightW;
        const otherLeft = next.leftCollapsed ? 0 : next.leftW;
        const maxL = Math.max(MIN_LEFT, Math.min(MAX_LEFT, totalW - otherRight - MIN_CANVAS));
        const maxR = Math.max(MIN_RIGHT, Math.min(MAX_RIGHT, totalW - otherLeft - MIN_CANVAS));
        return {
            leftW: clamp(next.leftW, MIN_LEFT, maxL),
            rightW: clamp(next.rightW, MIN_RIGHT, maxR),
            leftCollapsed: !!next.leftCollapsed,
            rightCollapsed: !!next.rightCollapsed,
            dockHeight: clamp(next.dockHeight || DEFAULT_LAYOUT.dockHeight, 130, 420),
            dockPinned: next.dockPinned !== false,
            dockOpen: !!next.dockOpen,
            dockTools: Array.isArray(next.dockTools)
                ? [...new Set(next.dockTools.filter((name) => DOCK_TOOLS.includes(name)))]
                : [],
            activeDock: DOCK_TOOLS.includes(next.activeDock) ? next.activeDock : null
        };
    }

    function applyLayout(save = false) {
        layout = clampLayout(layout);
        appEl.style.setProperty('--left-w', `${layout.leftW}px`);
        appEl.style.setProperty('--right-w', `${layout.rightW}px`);
        rightPanelEl.style.setProperty('--dock-height', `${layout.dockHeight}px`);
        appEl.classList.toggle('left-collapsed', layout.leftCollapsed);
        appEl.classList.toggle('right-collapsed', layout.rightCollapsed);

        toggleLeft.setAttribute('aria-pressed', String(!layout.leftCollapsed));
        toggleRight.setAttribute('aria-pressed', String(!layout.rightCollapsed));
        collapseLeft.setAttribute('aria-expanded', String(!layout.leftCollapsed));
        collapseRight.setAttribute('aria-expanded', String(!layout.rightCollapsed));
        reopenLeft.hidden = !layout.leftCollapsed;
        reopenRight.hidden = !layout.rightCollapsed;
        resLeft.setAttribute('aria-valuenow', String(layout.leftW));
        resRight.setAttribute('aria-valuenow', String(layout.rightW));
        dockResizer.setAttribute('aria-valuenow', String(layout.dockHeight));

        if (save) storage.savePrefs(layout);
        renderDock();
        if (codeEditor) requestAnimationFrame(() => codeEditor.layout());
        if (onLayoutChange) requestAnimationFrame(onLayoutChange);
    }

    function togglePanel(side) {
        if (side === 'left') layout.leftCollapsed = !layout.leftCollapsed;
        else layout.rightCollapsed = !layout.rightCollapsed;
        applyLayout(true);
    }

    function setupSplitter(el, side) {
        let dragging = null;

        el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            el.setPointerCapture(e.pointerId);
            el.classList.add('active');
            dragging = { startX: e.clientX, startW: side === 'left' ? layout.leftW : layout.rightW };
        });

        el.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - dragging.startX;
            if (side === 'left') layout.leftW = dragging.startW + dx;
            else layout.rightW = dragging.startW - dx;
            applyLayout(false);
        });

        const stop = (e) => {
            if (!dragging) return;
            dragging = null;
            el.classList.remove('active');
            try { el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
            applyLayout(true);
        };
        el.addEventListener('pointerup', stop);
        el.addEventListener('pointercancel', stop);

        el.addEventListener('dblclick', () => {
            if (side === 'left') layout.leftW = DEFAULT_LAYOUT.leftW;
            else layout.rightW = DEFAULT_LAYOUT.rightW;
            applyLayout(true);
        });

        el.addEventListener('keydown', (e) => {
            const step = e.shiftKey ? 40 : 16;
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            const dir = e.key === 'ArrowRight' ? 1 : -1;
            if (side === 'left') layout.leftW += dir * step;
            else layout.rightW -= dir * step;
            applyLayout(true);
        });
    }

    setupSplitter(resLeft, 'left');
    setupSplitter(resRight, 'right');

    collapseLeft.addEventListener('click', () => togglePanel('left'));
    collapseRight.addEventListener('click', () => togglePanel('right'));
    reopenLeft.addEventListener('click', () => togglePanel('left'));
    reopenRight.addEventListener('click', () => togglePanel('right'));
    toggleLeft.addEventListener('click', () => togglePanel('left'));
    toggleRight.addEventListener('click', () => togglePanel('right'));

    function renderDock() {
        const visible = dockVisible && openDockTools.size > 0;
        if (visible) {
            layout.dockHeight = clamp(layout.dockHeight, 130, maxDockHeight());
            rightPanelEl.style.setProperty('--dock-height', `${layout.dockHeight}px`);
            dockResizer.setAttribute('aria-valuenow', String(layout.dockHeight));
        }
        toolDockEl.hidden = !visible;
        dockResizer.hidden = !visible;
        rightPanelEl.classList.toggle('has-dock', visible);
        dockPinBtn.setAttribute('aria-pressed', String(layout.dockPinned));
        dockPinBtn.setAttribute('aria-label', layout.dockPinned ? 'Enable auto-hide' : 'Pin tool window');
        dockPinBtn.title = layout.dockPinned ? 'Pinned: click to enable auto-hide' : 'Auto-hide: click to pin';

        for (const name of DOCK_TOOLS) {
            const selected = visible && name === activeDock;
            dockLauncherEls[name].setAttribute('aria-pressed', String(selected));
            dockLauncherEls[name].setAttribute('aria-selected', String(selected));
            paneEls[name].hidden = !visible || name !== activeDock;
        }

        const titles = { serial: 'Serial Monitor', scope: 'Oscilloscope', output: 'Output', libs: 'Libraries' };
        const titleIcons = { serial: 'terminal', scope: 'wave-square', output: 'file-lines', libs: 'book-open' };
        dockTitleEl.innerHTML = visible
            ? `${icon(titleIcons[activeDock])}<span>${titles[activeDock]}</span>`
            : `${icon('window-maximize')}<span>Tool Window</span>`;
        if (visible && activeDock === 'output') {
            delete dockLauncherEls.output.dataset.alert;
            dockLauncherEls.output.setAttribute('aria-label', 'Output');
        }
        if (!visible || activeDock !== 'scope') stopScope();
        else startScope();
        if (codeEditor) requestAnimationFrame(() => codeEditor.layout());
    }

    function persistDock() {
        layout.dockTools = [...openDockTools];
        layout.activeDock = activeDock;
        layout.dockOpen = dockVisible;
        storage.savePrefs(layout);
    }

    function openDockTool(name) {
        if (!DOCK_TOOLS.includes(name)) return;
        if (dockVisible && activeDock === name && openDockTools.has(name)) {
            openDockTools.delete(name);
            if (openDockTools.size === 0) {
                dockVisible = false;
                activeDock = null;
            } else {
                activeDock = [...openDockTools][0];
            }
        } else {
            openDockTools.add(name);
            activeDock = name;
            dockVisible = true;
        }
        renderDock();
        persistDock();
    }

    function closeDockTool() {
        if (!activeDock) return;
        openDockTools.delete(activeDock);
        activeDock = openDockTools.size ? [...openDockTools][0] : null;
        dockVisible = !!activeDock;
        renderDock();
        persistDock();
    }

    function hideAutoDock() {
        if (layout.dockPinned || !dockVisible) return;
        dockVisible = false;
        renderDock();
        persistDock();
    }

    for (const [name, el] of Object.entries(dockLauncherEls)) {
        el.addEventListener('click', () => openDockTool(name));
    }
    dockPinBtn.addEventListener('click', () => {
        layout.dockPinned = !layout.dockPinned;
        renderDock();
        persistDock();
    });
    dockCloseBtn.addEventListener('click', closeDockTool);
    document.addEventListener('pointerdown', (e) => {
        const target = e.target;
        if (target instanceof Element && !target.closest('#toolDock, .dock-launcher')) hideAutoDock();
    });
    document.addEventListener('focusin', (e) => {
        const target = e.target;
        if (target instanceof Element && !target.closest('#toolDock, .dock-launcher')) hideAutoDock();
    });

    let dockDrag = null;
    dockResizer.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        dockResizer.setPointerCapture(e.pointerId);
        dockResizer.classList.add('active');
        dockDrag = { startY: e.clientY, startHeight: layout.dockHeight };
    });
    dockResizer.addEventListener('pointermove', (e) => {
        if (!dockDrag) return;
        const maxHeight = maxDockHeight();
        layout.dockHeight = clamp(dockDrag.startHeight + dockDrag.startY - e.clientY, 130, maxHeight);
        applyLayout(false);
    });
    function maxDockHeight() {
        return Math.max(130, Math.min(420, rightPanelEl.clientHeight - 430));
    }
    const stopDockResize = (e) => {
        if (!dockDrag) return;
        dockDrag = null;
        dockResizer.classList.remove('active');
        try { dockResizer.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
        applyLayout(true);
    };
    dockResizer.addEventListener('pointerup', stopDockResize);
    dockResizer.addEventListener('pointercancel', stopDockResize);
    dockResizer.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const step = e.shiftKey ? 40 : 16;
        layout.dockHeight = clamp(layout.dockHeight + (e.key === 'ArrowUp' ? step : -step), 130, maxDockHeight());
        applyLayout(true);
    });
    dockResizer.addEventListener('dblclick', () => {
        layout.dockHeight = DEFAULT_LAYOUT.dockHeight;
        applyLayout(true);
    });

    inspectorCloseEl.addEventListener('click', () => {
        inspectorHidden = true;
        inspectorEl.hidden = true;
    });

    function showTab(name) {
        if (name === 'code') {
            if (!layout.dockPinned) hideAutoDock();
            return;
        }
        openDockTool(name);
    }

    function showInspector() {
        inspectorHidden = false;
        buildProps();
    }

    function appendLog(el, text, cls = '') {
        const line = document.createElement('div');
        if (cls) line.className = cls;
        line.textContent = text;
        el.appendChild(line);
        while (el.children.length > 200) el.firstChild.remove();
        el.scrollTop = el.scrollHeight;
    }

    function log(text, cls = '') {
        appendLog(outputLog, text, cls);
        if (cls === 'err' && (!dockVisible || activeDock !== 'output')) {
            dockLauncherEls.output.dataset.alert = 'true';
            dockLauncherEls.output.setAttribute('aria-label', 'Output (new error)');
        }
    }

    function updateSerialStatus() {
        if (sim.mode !== 'run' && !sim.serialBaud) {
            serialStatusEl.hidden = true;
            return;
        }
        if (!sim.running && !sim.serialBaud) {
            serialStatusEl.hidden = true;
            return;
        }
        const monBaud = Number(serialBaudEl.value) || 9600;
        if (!sim.serialBaud) {
            serialStatusEl.textContent = 'Serial disabled: call Serial.begin(...) in setup()';
            serialStatusEl.hidden = false;
        } else if (sim.serialBaud !== monBaud) {
            serialStatusEl.textContent = `Baud mismatch: sketch ${sim.serialBaud} ≠ monitor ${monBaud}`;
            serialStatusEl.hidden = false;
        } else {
            serialStatusEl.hidden = true;
        }
    }

    function serialWrite(text, newline = true, cls = '') {
        const monBaud = Number(serialBaudEl.value) || 9600;
        if (!sim.serialBaud || sim.serialBaud !== monBaud) {
            if (newline) sim.serialBuf = '';
            updateSerialStatus();
            return;
        }
        sim.serialBuf += text;
        if (!newline) return;
        const prefix = serialTime.checked ? `[${new Date().toTimeString().slice(0, 8)}] ` : '';
        appendLog(serialLog, prefix + sim.serialBuf, cls);
        sim.serialBuf = '';
    }

    function installedHeaderSet() {
        return new Set(installedLibs.map((l) => l.header));
    }

    function renderLibs() {
        const q = (libSearchEl.value || '').trim().toLowerCase();
        const cat = libCatEl.value || 'all';
        const inst = new Set(installedLibs.map((l) => l.id));
        const filtered = LIBRARY_CATALOG.filter((lib) =>
            (cat === 'all' || lib.category === cat) &&
            (!q || lib.name.toLowerCase().includes(q) || lib.header.toLowerCase().includes(q) || lib.desc.toLowerCase().includes(q) || lib.parts.some((pt) => pt.toLowerCase().includes(q)))
        );
        libListEl.innerHTML = filtered.length ? filtered.map((lib) => {
            const isInst = inst.has(lib.id);
            return `<div class="lib-card${isInst ? ' installed' : ''}">` +
                `<div class="lib-head"><span class="lib-name">${esc(lib.name)}</span><span class="lib-tag">${esc(lib.category)}</span></div>` +
                `<div class="lib-meta">v${esc(lib.version)} · #include &lt;${esc(lib.header)}&gt;</div>` +
                `<p class="lib-desc">${esc(lib.desc)}</p>` +
                `<div class="lib-parts">Parts: ${esc(lib.parts.join(', '))}</div>` +
                `<div class="row">` +
                (isInst
                    ? `<button class="btn primary" type="button" data-lib-ex="${lib.id}" title="Use ${esc(lib.name)} example"><i class="fa-solid fa-code" aria-hidden="true"></i> Use Example</button><button class="btn danger" type="button" data-lib-un="${lib.id}" title="Uninstall ${esc(lib.name)}"><i class="fa-solid fa-trash-can" aria-hidden="true"></i> Uninstall</button>`
                    : `<button class="btn primary" type="button" data-lib-in="${lib.id}" title="Download and install ${esc(lib.name)}"><i class="fa-solid fa-download" aria-hidden="true"></i> Download &amp; Install</button>`) +
                `</div></div>`;
        }).join('') : '<p class="hint">No matching libraries found.</p>';
    }

    function updatePinEdge(cur, nextDigital) {
        const now = performance.now();
        if (cur.digital !== nextDigital && cur.lastEdgeMs) {
            const halfPeriodMs = now - cur.lastEdgeMs;
            if (halfPeriodMs >= 5 && halfPeriodMs <= 10000) {
                cur.estFreq = Math.round((500 / halfPeriodMs) * 10) / 10;
            }
        }
        if (cur.digital !== nextDigital) cur.lastEdgeMs = now;
    }

    const hal = createSimHal({
        state,
        sim,
        updatePinEdge,
        onSerialBegin(baud) {
            sim.serialBaud = Math.round(Number(baud) || 0);
            updateSerialStatus();
        },
        onSerialPrint: (text, newline) => serialWrite(text, newline),
        onRender: () => {
            if (renderer) renderer.render();
            const p = state.sel && state.sel.k === 'part' && state.sel.ids.length === 1 ? state.partById(state.sel.ids[0]) : null;
            const rev = p ? `${p.id}:${p._rev ? 1 : 0}` : '';
            if (rev !== lastInspectorRev) buildProps();
        }
    });

    function pushInputsToWorker() {
        if (!sim.running || !sim.worker) return;
        const snap = hal.getUiInputSnapshot();
        sim.worker.postMessage({
            type: 'UI_INPUTS',
            digital: snap.digital,
            analog: snap.analog
        });
    }

    function handleWorkerMessage(e) {
        const msg = e.data;
        if (!msg || !sim.running) return;

        if (msg.type === 'COMPILE_SUCCESS') {
            if (msg.mode === 'compile') {
                log('Sketch compiled successfully', 'ok');
                setCodeStatus('Compiled', 'ok');
                stopSim(true);
            } else {
                log('Compiled ATmega328P sketch — simulation running', 'ok');
                setCodeStatus('Running', 'ok');
            }
            return;
        }

        if (msg.type === 'COMPILE_ERROR') {
            log(`Compile error: ${msg.message}`, 'err');
            setCodeStatus('Compile error', 'error');
            stopSim(true);
            return;
        }

        if (msg.type === 'TELEMETRY') {
            hal.applyWorkerTelemetry(msg);
            return;
        }

        if (msg.type === 'REBOOT') {
            log(`Board rebooted (${msg.source || 'WDT'})`, 'sys');
            stopSim(true);
        }
    }

    function stopSim(quiet = false) {
        const previousMode = sim.mode;
        if (sim.syncTimer) clearInterval(sim.syncTimer);
        sim.syncTimer = 0;
        if (sim.worker) {
            sim.worker.postMessage({ type: 'STOP' });
            sim.worker.terminate();
            sim.worker = null;
        }
        sim.serialBaud = 0;
        sim.lastActivePin = null;
        for (const p of state.parts) {
            if (p._liveSegs != null) delete p._liveSegs;
            if (p.brightness != null) delete p.brightness;
        }
        const wasRunning = sim.running;
        sim.running = false;
        sim.mode = 'idle';
        updateSerialStatus();
        codeCompileBtn.disabled = false;
        codeRunBtn.disabled = false;
        codeStopBtn.disabled = true;
        if (wasRunning && !quiet) {
            if (renderer) renderer.render();
            log(previousMode === 'compile' ? 'Compilation cancelled' : 'Simulation stopped', 'sys');
        }
    }

    function lintSketch(src) {
        const res = compileArduino(src, installedHeaderSet());
        if (codeEditor) codeEditor.setMarkers(res.diagnostics);
        return res;
    }

    function setCodeStatus(text, state = '') {
        codeStatusEl.textContent = text;
        if (state) codeStatusEl.dataset.state = state;
        else delete codeStatusEl.dataset.state;
    }

    function startSim(mode = 'run') {
        stopSim(true);
        const src = codeEditor ? codeEditor.getValue() : '';
        if (codeEditor) codeEditor.setMarkers([]);

        sim.running = true;
        sim.mode = mode;
        sim.startedAt = performance.now();
        sim.serialBaud = 0;
        sim.lastActivePin = null;
        sim.pinStates.clear();
        sim.serialBuf = '';
        sim.serialRx = [];
        updateSerialStatus();
        codeCompileBtn.disabled = true;
        codeRunBtn.disabled = true;
        codeStopBtn.disabled = false;
        setCodeStatus(mode === 'compile' ? 'Compiling…' : 'Starting…');

        const worker = new Worker(new URL('../runtime/arduino.worker.js', import.meta.url), { type: 'module' });
        sim.worker = worker;
        worker.onmessage = handleWorkerMessage;
        worker.onerror = (err) => {
            log(`Worker error: ${err.message}`, 'err');
            setCodeStatus('Worker error', 'error');
            stopSim(true);
        };

        worker.postMessage({ type: mode === 'compile' ? 'COMPILE' : 'RUN', code: src });
        if (mode === 'run') sim.syncTimer = setInterval(pushInputsToWorker, 33);
    }

    function pinLabel(pinNum) {
        return pinNum >= 14 ? `A${pinNum - 14}` : `D${pinNum}`;
    }

    function parseScopePin(mode) {
        const md = /^d(\d+)$/.exec(mode);
        if (md) return Number(md[1]);
        const ma = /^a(\d+)$/.exec(mode);
        if (ma) return 14 + Number(ma[1]);
        const mp = /^pin:(\d+)$/.exec(mode);
        if (mp) return Number(mp[1]);
        return null;
    }

    function sampleSignal(dt) {
        let mode = scopeSrc.value;
        const pot = state.parts.find((p) => p.type === 'pot');
        const buzz = state.parts.find((p) => p.type === 'buzzer');
        const bat = state.parts.find((p) => p.type === 'battery' || p.type === 'coin' || p.type === 'aa');

        if (mode === 'auto') {
            if (sim.running && sim.lastActivePin != null) mode = `pin:${sim.lastActivePin}`;
            else if (buzz && buzz.props.on) mode = 'buzzer';
            else if (pot) mode = 'pot';
            else if (bat) mode = 'battery';
            else mode = 'pot';
        }

        const pinNum = parseScopePin(mode);
        if (pinNum != null) {
            const st = sim.pinStates.get(pinNum);
            const name = pinLabel(pinNum);
            if (st && st.freq > 0) {
                scopePhase += dt * st.freq * 0.04;
                const v = (scopePhase % 1) < 0.5 ? 5 : 0;
                return { v, maxV: 5, freq: st.freq, label: `Arduino ${name} tone (${st.freq} Hz)` };
            }
            if (st && st.pwm > 0 && st.pwm < 255) {
                const duty = st.pwm / 255;
                scopePhase += dt * 4;
                const v = (scopePhase % 1) < duty ? 5 : 0;
                return { v, maxV: 5, freq: 490, label: `Arduino ${name} PWM (${Math.round(duty * 100)}%)` };
            }
            const v = st?.digital ? 5 : 0;
            const freq = st?.estFreq || 0;
            return { v, maxV: 5, freq, label: st ? `Arduino ${name} (${v ? 'HIGH 5V' : 'LOW 0V'})` : `Arduino ${name} (inactive 0 V)` };
        }

        if (mode === 'buzzer') {
            const freq = Math.max(1, Number(buzz?.props.freq) || 440);
            const on = !!(buzz && buzz.props.on);
            scopePhase += dt * freq * 0.04;
            const v = on ? ((scopePhase % 1) < 0.5 ? 5 : 0) : 0;
            return { v, maxV: 5, freq: on ? freq : 0, label: on ? `Buzzer square wave (${freq} Hz)` : 'Buzzer silent (0 V)' };
        }
        if (mode === 'battery') {
            const v = Number(bat?.props.voltage) || 0;
            const maxV = Math.max(5, Math.ceil(v / 5) * 5);
            return { v, maxV, freq: 0, label: bat ? `${DEFS[bat.type].name}: ${v.toFixed(1)} V DC` : 'No battery on canvas' };
        }
        const v = pot ? (Math.max(0, Math.min(100, Number(pot.props.pos) || 0)) / 100) * 5 : 0;
        return { v, maxV: 5, freq: 0, label: pot ? `Potentiometer wiper: ${v.toFixed(2)} V` : 'Add a potentiometer or run a sketch to drive trace.' };
    }

    function stopScope() {
        if (scopeRAF) cancelAnimationFrame(scopeRAF);
        scopeRAF = 0;
    }

    function drawScope() {
        const w = Math.max(120, Math.round(scopeEl.clientWidth || 260));
        const h = 170;
        if (scopeEl.width !== w) scopeEl.width = w;
        if (scopeEl.height !== h) scopeEl.height = h;
        const ctx = scopeEl.getContext('2d');
        const rate = Number(scopeRate.value) || 2;
        const sample = sampleSignal(0.016 * rate);

        if (!scopePaused) {
            for (let k = 0; k < rate; k++) {
                const s = k === 0 ? sample : sampleSignal(0.016);
                scopeData.push(s.v);
                if (scopeData.length > w) scopeData.shift();
            }
        }

        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(60,182,244,.16)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const y = 12 + ((h - 24) * i) / 4;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }
        for (let x = 0; x < w; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 12);
            ctx.lineTo(x, h - 12);
            ctx.stroke();
        }

        const maxV = sample.maxV || 5;
        const yOf = (val) => h - 12 - (Math.max(0, Math.min(maxV, val)) / maxV) * (h - 24);
        ctx.beginPath();
        scopeData.forEach((val, i) => {
            const x = w - scopeData.length + i;
            if (i === 0) ctx.moveTo(x, yOf(val));
            else ctx.lineTo(x, yOf(val));
        });
        ctx.strokeStyle = '#3cb6f4';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        const min = scopeData.length ? Math.min(...scopeData) : 0;
        const max = scopeData.length ? Math.max(...scopeData) : 0;
        scopeStats.textContent = `${sample.v.toFixed(2)} V · Vpp ${(max - min).toFixed(2)} V · ${sample.freq} Hz`;
        if (sample.label !== scopeText) {
            scopeHint.textContent = sample.label;
            scopeText = sample.label;
        }
        scopeRAF = requestAnimationFrame(drawScope);
    }

    function startScope() {
        if (!scopeRAF) scopeRAF = requestAnimationFrame(drawScope);
    }

    serialBaudEl.addEventListener('change', updateSerialStatus);
    serialForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = serialInput.value.trim();
        if (!text) return;
        appendLog(serialLog, `> ${text}`, 'in');
        if (sim.mode === 'run' && sim.worker) {
            sim.worker.postMessage({ type: 'SERIAL_RX', text: `${text}\n` });
        }
        serialInput.value = '';
    });
    document.getElementById('serialClear').addEventListener('click', () => { serialLog.innerHTML = ''; });
    document.getElementById('outClear').addEventListener('click', () => { outputLog.innerHTML = ''; });
    document.getElementById('outNetlist').addEventListener('click', () => {
        const { groups } = buildNets(state.parts, state.wires, DEFS);
        log('— circuit netlist —', 'sys');
        let count = 0;
        for (const members of groups.values()) {
            if (members.length < 2) continue;
            count += 1;
            const labels = members.slice(0, 6).map((m) => {
                const [pid, pidx] = m.split(':');
                const part = state.partById(pid);
                const pn = part ? DEFS[part.type]?.pins[Number(pidx)]?.n : '';
                return part ? `${DEFS[part.type].name}.${pn}` : m;
            });
            if (members.length > 6) labels.push(`+${members.length - 6} more`);
            log(`Net ${count}: ${labels.join(' ↔ ')}`);
        }
        if (!count) log('No connected nets yet. Wire two pins or mount parts on a breadboard.', 'sys');
    });

    const pwmPins = new Set([3, 5, 6, 9, 10, 11]);
    const pinOpts = [];
    for (let d = 13; d >= 0; d--) {
        pinOpts.push(`<option value="d${d}">Arduino D${d}${pwmPins.has(d) ? ' (PWM ~)' : ''}</option>`);
    }
    for (let a = 0; a <= 5; a++) {
        pinOpts.push(`<option value="a${a}">Arduino A${a}</option>`);
    }
    scopeSrc.innerHTML = '<option value="auto" selected>Auto (Active signal)</option>' +
        pinOpts.join('') +
        '<option value="pot">Potentiometer (V)</option>' +
        '<option value="buzzer">Buzzer (Square wave)</option>' +
        '<option value="battery">Battery DC</option>';
    scopeSrc.addEventListener('change', () => { scopeData.length = 0; });

    scopePauseBtn.addEventListener('click', () => {
        scopePaused = !scopePaused;
        const label = scopePaused ? 'Resume oscilloscope' : 'Pause oscilloscope';
        scopePauseBtn.innerHTML = icon(scopePaused ? 'play' : 'pause');
        scopePauseBtn.setAttribute('aria-label', label);
        scopePauseBtn.title = label;
    });

    presetEl.innerHTML = '<option value="">Examples…</option>' +
        Object.entries(SKETCH_PRESETS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');

    const initialCode = storage.loadSketch(DEFAULT_SKETCH);
    let pendingSketch = null;
    let pendingReadOnly = null;
    let editorReadyResolve;
    const editorReady = new Promise((resolve) => {
        editorReadyResolve = resolve;
    });

    createCppEditor(sketchEl, {
        initialValue: initialCode,
        getInstalledHeaders: installedHeaderSet,
        onChange(code) {
            storage.saveSketch(code);
            clearTimeout(lintTimer);
            lintTimer = setTimeout(() => lintSketch(code), 300);
        },
        onRun: () => startSim('run')
    }).then((ed) => {
        codeEditor = ed;
        if (pendingSketch != null) {
            ed.setValue(pendingSketch);
            pendingSketch = null;
        }
        if (pendingReadOnly != null) {
            ed.setReadOnly(pendingReadOnly);
            pendingReadOnly = null;
        }
        lintSketch(ed.getValue());
        editorReadyResolve(ed);
    });

    renderLibs();
    storage.syncLibs((remote) => {
        installedLibs = remote;
        renderLibs();
        if (codeEditor) lintSketch(codeEditor.getValue());
    });
    libSearchEl.addEventListener('input', renderLibs);
    libCatEl.addEventListener('change', renderLibs);
    libListEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const inId = btn.getAttribute('data-lib-in');
        const unId = btn.getAttribute('data-lib-un');
        const exId = btn.getAttribute('data-lib-ex');
        if (inId && LIB_BY_ID[inId]) {
            btn.disabled = true;
            btn.textContent = 'Installing…';
            installedLibs = await storage.installLib(LIB_BY_ID[inId]);
            renderLibs();
            if (codeEditor) lintSketch(codeEditor.getValue());
            log(`Installed library ${LIB_BY_ID[inId].name} (${LIB_BY_ID[inId].header})`, 'ok');
        } else if (unId) {
            installedLibs = await storage.uninstallLib(unId);
            renderLibs();
            if (codeEditor) lintSketch(codeEditor.getValue());
            log(`Uninstalled library ${LIB_BY_ID[unId]?.name || unId}`, 'sys');
        } else if (exId && LIB_BY_ID[exId]) {
            const code = LIB_BY_ID[exId].example;
            if (codeEditor) codeEditor.setValue(code);
            storage.saveSketch(code);
            lintSketch(code);
            showTab('code');
        }
    });

    presetEl.addEventListener('change', () => {
        const preset = SKETCH_PRESETS[presetEl.value];
        if (!preset) return;
        if (codeEditor) codeEditor.setValue(preset.code);
        storage.saveSketch(preset.code);
        lintSketch(preset.code);
        presetEl.value = '';
    });

    storage.syncSketch((code) => {
        if (codeEditor) codeEditor.setValue(code);
        lintSketch(code);
    });

    codeCompileBtn.addEventListener('click', () => startSim('compile'));
    codeRunBtn.addEventListener('click', () => startSim('run'));
    codeStopBtn.addEventListener('click', () => {
        stopSim(false);
        setCodeStatus('Stopped');
    });
    document.getElementById('codeReset').addEventListener('click', () => {
        stopSim(true);
        if (codeEditor) codeEditor.setValue(DEFAULT_SKETCH);
        storage.saveSketch(DEFAULT_SKETCH);
        lintSketch(DEFAULT_SKETCH);
        setCodeStatus('Ready');
        log('Sketch reset to Blink example', 'sys');
    });

    function buildPalette() {
        paletteEl.innerHTML = ORDER.map((t) => {
            const d = DEFS[t];
            const b = d.bb;
            const fake = { props: structuredClone(d.props) };
            return `<button class="part-btn" data-type="${t}" aria-label="Add ${d.name}" data-tip="${esc(d.name)}: ${esc(d.desc)}"><svg viewBox="${b[0]} ${b[1]} ${b[2] - b[0]} ${b[3] - b[1]}" preserveAspectRatio="xMidYMid meet">${d.art(fake)}</svg><span>${d.name}</span></button>`;
        }).join('');
    }

    paletteEl.addEventListener('click', (e) => {
        const b = e.target.closest('.part-btn');
        if (!b) return;
        actions.addPartAtCenter(b.getAttribute('data-type'));
    });

    function selKey() {
        if (!state.sel) return '';
        return state.sel.k === 'part' ? `p:${state.sel.ids.join(',')}` : `w:${state.sel.id}`;
    }
    let lastInspectorRev = '';

    function buildProps() {
        const selPart = state.sel && state.sel.k === 'part' && state.sel.ids.length === 1 ? state.partById(state.sel.ids[0]) : null;
        lastInspectorRev = selPart ? `${selPart.id}:${selPart._rev ? 1 : 0}` : '';
        const sk = selKey();
        if (sk !== lastSelKey) {
            inspectorHidden = false;
            lastSelKey = sk;
        }
        if (!state.sel || inspectorHidden) {
            inspectorEl.hidden = true;
            return;
        }
        inspectorEl.hidden = false;

        if (state.sel.k === 'part' && state.sel.ids.length > 1) {
            inspectorTitleEl.textContent = 'Selection';
            propsEl.innerHTML = `<p class="name">${state.sel.ids.length} parts selected</p>` +
                '<p class="hint">Drag any selected part to move them together. Shift-click to add or remove.</p>' +
                `<div class="row">${actionButton('arrows-spin', 'Rotate', 'rotate')}${actionButton('copy', 'Duplicate', 'dup')}${actionButton('trash-can', 'Delete', 'del', 'btn danger')}</div>`;
            return;
        }
        if (state.sel.k === 'part') {
            const p = state.partById(state.sel.ids[0]);
            if (!p) { inspectorEl.hidden = true; return; }
            const d = DEFS[p.type];
            inspectorTitleEl.textContent = 'Component';
            propsEl.innerHTML = `<p class="name">${d.name}</p>` +
                `<p class="part-desc">${esc(d.desc)}</p>` +
                (d.polarity ? '<p class="pol-note"><b>Polarized</b> &mdash; match the + and &minus; pins.</p>' : '') +
                (d.polNote ? `<p class="pol-note">${d.polNote}</p>` : '') +
                (p._rev ? '<p class="pol-warning"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Connected backwards. Swap the + and &minus; wires.</p>' : '') +
                (d.fields.length ? d.fields.map((f) => fieldHTML(f, p)).join('') : '<p class="hint">Wire pins to connect this part in your circuit.</p>') +
                `<div class="row">` +
                (d.click ? `<button class="btn primary" type="button" data-act="click" aria-label="${esc(d.act)}" title="${esc(d.act)}"><i class="fa-solid fa-hand-pointer" aria-hidden="true"></i> ${esc(d.act)}</button>` : '') +
                `${actionButton('arrows-spin', 'Rotate', 'rotate')}${actionButton('copy', 'Copy', 'dup')}${actionButton('trash-can', 'Delete', 'del', 'btn danger')}</div>`;
            return;
        }
        const w = state.wires.find((x) => x.id === state.sel.id);
        if (!w) { inspectorEl.hidden = true; return; }
        const A = pinInfo(w.a, state.partById, DEFS);
        const B = pinInfo(w.b, state.partById, DEFS);
        const hasCustom = Array.isArray(w.pts) && w.pts.length > 0;
        inspectorTitleEl.textContent = 'Wire';
        propsEl.innerHTML = `<p class="ends">${esc(DEFS[A.part.type].name)} <span>&middot;</span> ${esc(A.pin.n)}<br><span>to</span><br>${esc(DEFS[B.part.type].name)} <span>&middot;</span> ${esc(B.pin.n)}</p>` +
            `<label>Color</label><div class="swatches">${WIRE_COLORS.map((c) => `<button type="button" class="sw" style="background:${c}" data-wc="${c}" aria-label="Wire color ${c}" title="Wire color ${c}" aria-pressed="${c === w.color}"></button>`).join('')}</div>` +
            '<p class="hint">Drag endpoints to reconnect or drop on empty space to disconnect. Drag corner handles or any wire segment (or double-click) to reshape.</p>' +
            `<div class="row">` +
            (hasCustom ? actionButton('route', 'Auto-route wire', 'resetWire') : '') +
            `${actionButton('link-slash', 'Disconnect wire', 'del', 'btn danger')}</div>`;
    }

    propsEl.addEventListener('click', (e) => {
        const t = e.target.closest('button');
        if (!t) return;
        const act = t.getAttribute('data-act');
        const wc = t.getAttribute('data-wc');
        const sk = t.getAttribute('data-sk');
        const sv = t.getAttribute('data-sv');
        const kp = t.getAttribute('data-kp-key');
        if (kp !== null && state.sel?.k === 'part' && state.sel.ids.length === 1) {
            actions.updatePartProp(state.sel.ids[0], 'key', kp);
            buildProps();
        } else if (act === 'rotate') actions.rotateSel();
        else if (act === 'dup') actions.dupSel();
        else if (act === 'del') actions.delSel();
        else if (act === 'resetWire' && state.sel?.k === 'wire') {
            const w = state.wires.find((x) => x.id === state.sel.id);
            if (w) { delete w.pts; buildProps(); renderer.render(); actions.save(); }
        } else if (act === 'click' && state.sel?.k === 'part') {
            const p = state.partById(state.sel.ids[0]);
            if (p && DEFS[p.type].click) actions.clickPart(p);
        } else if (wc && state.sel && state.sel.k === 'wire') {
            actions.setWireColor(state.sel.id, wc);
        } else if (sk && sv && state.sel && state.sel.k === 'part' && state.sel.ids.length === 1) {
            actions.updatePartProp(state.sel.ids[0], sk, sv);
            buildProps();
        }
    });

    function onField(e) {
        if (!state.sel || state.sel.k !== 'part' || state.sel.ids.length !== 1) return;
        const pid = state.sel.ids[0];
        const target = e.target;

        if (target.id === 'resVal' || target.id === 'resUnit') {
            const num = Number(document.getElementById('resVal')?.value);
            const mul = Number(document.getElementById('resUnit')?.value) || 1;
            if (!Number.isFinite(num) || num <= 0) return;
            const ohms = Math.max(0.1, Math.min(99e6, Number((num * mul).toPrecision(4))));
            actions.updatePartProp(pid, 'ohms', ohms);
            if (e.type === 'change') buildProps();
            else {
                const lbl = propsEl.querySelector('[data-rlabel]');
                const p = state.partById(pid);
                if (lbl && p) lbl.textContent = `${formatOhms(ohms)} ${RES_COL[p.props.tol || 'd']?.tol || '±5%'}`;
            }
            return;
        }
        if (target.id === 'resPreset' && target.value) {
            actions.updatePartProp(pid, 'ohms', Number(target.value));
            buildProps();
            return;
        }
        if (target.hasAttribute('data-band')) {
            const b0 = document.getElementById('rb0')?.value || 'r';
            const b1 = document.getElementById('rb1')?.value || 'r';
            const b2 = document.getElementById('rb2')?.value || 'n';
            actions.updatePartProp(pid, 'ohms', ohmsFromBands(b0, b1, b2));
            buildProps();
            return;
        }

        const k = target.getAttribute && target.getAttribute('data-k');
        if (!k) return;
        let val;
        if (target.type === 'checkbox') val = target.checked;
        else if (target.type === 'range' || target.type === 'number' || target.hasAttribute('data-num')) {
            val = Number(target.value);
            if (!Number.isFinite(val)) return;
        } else {
            val = target.value;
        }
        actions.updatePartProp(pid, k, val);
        if (target.type === 'range') {
            const lbl = propsEl.querySelector(`[data-rval="${k}"]`);
            if (lbl) lbl.textContent = `${val}${target.getAttribute('data-unit') || ''}`;
        } else if (k === 'tol') {
            buildProps();
        }
    }
    propsEl.addEventListener('input', onField);
    propsEl.addEventListener('change', onField);

    showTab('code');
    applyLayout(false);
    storage.syncPrefs((remote) => {
        layout = { ...DEFAULT_LAYOUT, ...remote };
        openDockTools = new Set(
            Array.isArray(layout.dockTools) ? layout.dockTools.filter((name) => DOCK_TOOLS.includes(name)) : []
        );
        activeDock = openDockTools.has(layout.activeDock) ? layout.activeDock : [...openDockTools][0] || null;
        dockVisible = Boolean(layout.dockPinned !== false && layout.dockOpen && activeDock);
        layout.dockTools = [...openDockTools];
        layout.activeDock = activeDock;
        layout.dockOpen = dockVisible;
        applyLayout(false);
    });

    return {
        buildPalette,
        buildProps,
        refreshPolarity: () => hal.driveCircuitFromPins(),
        togglePanel,
        showInspector,
        showTab,
        log,
        setSketch(code) {
            stopSim(true);
            if (codeEditor) {
                codeEditor.setValue(code);
                lintSketch(code);
            } else {
                pendingSketch = code;
            }
            storage.saveSketch(code);
            setCodeStatus('Ready');
        },
        getSketch() {
            return codeEditor ? codeEditor.getValue() : '';
        },
        setReadOnly(readOnly) {
            if (codeEditor) codeEditor.setReadOnly(readOnly);
            else pendingReadOnly = !!readOnly;
        },
        whenEditorReady() {
            return editorReady;
        },
        stopSimulation() {
            stopSim(true);
            setCodeStatus('Stopped');
        },
        applyLayout: () => applyLayout(false)
    };
}