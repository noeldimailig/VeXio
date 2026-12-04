const worker = new Worker(new URL('./arduino.worker.js', import.meta.url), { type: 'module' });

worker.onmessage = ({ data }) => {
    if (data.type === 'COMPILE_ERROR') {
        showCompilerErrorInEditor(data.message);
    } else if (data.type === 'TELEMETRY') {
        // 1. Update breadboard wire voltages & 7-segment/LED components
        for (const [pin, state] of Object.entries(data.pins)) {
            updateBreadboardPin(+pin, state.outputVolts, state.logicLevel);
        }
        // 2. Append transmitted UART bytes to your Serial Monitor
        if (data.serialBytes.length > 0) {
            appendSerialMonitor(String.fromCharCode(...data.serialBytes));
        }
        // 3. Update live PWM frequency/duty-cycle readouts
        updateOscilloscopeReadouts(data.pwmMetrics, data.totalCycles);
    } else if (data.type === 'WAVEFORM_DATA') {
        drawOscilloscopeTrace(data.pin, data.points, data.metrics);
    }
};

// Example UI hooks:
export const runCode = (cppCode) => worker.postMessage({ type: 'RUN', code: cppCode });
export const stopCode = () => worker.postMessage({ type: 'STOP' });
export const pressPushbutton = (pin, isPressed) =>
    worker.postMessage({ type: 'EXT_PIN_VOLTAGE', pin, volts: isPressed ? 5.0 : null });
export const turnPotentiometer = (channel, volts) =>
    worker.postMessage({ type: 'EXT_ANALOG_VOLTAGE', channel, volts });
export const sendSerialInput = (text) =>
    worker.postMessage({ type: 'SERIAL_RX', text });