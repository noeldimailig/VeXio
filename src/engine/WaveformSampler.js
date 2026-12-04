export class WaveformSampler {
    constructor(maxEdgesPerChannel = 10000) {
        this.maxEdges = maxEdgesPerChannel;
        // 20 digital channels (0..13, A0..A5) + 6 analog voltage channels (A0..A5)
        this.digitalEdges = Array.from({ length: 20 }, () => []);
        this.analogSamples = Array.from({ length: 6 }, () => []);
        this.currentDigital = new Float32Array(20).fill(0);
    }

    reset() {
        for (let i = 0; i < 20; i++) {
            this.digitalEdges[i].length = 0;
            this.currentDigital[i] = 0;
        }
        for (let i = 0; i < 6; i++) {
            this.analogSamples[i].length = 0;
        }
    }

    // Hook directly into ArduinoUno's onPinChange callback
    recordDigitalEdge(pin, outputVolts, logicLevel, totalCycles) {
        // Convert PULLUP_5V or null (High-Z) into actual voltage for oscilloscope rendering
        const volts = outputVolts === 5.0 || outputVolts === 'PULLUP_5V' ? 5.0 : 0.0;
        if (this.currentDigital[pin] === volts && this.digitalEdges[pin].length > 0) return;

        this.currentDigital[pin] = volts;
        const buf = this.digitalEdges[pin];
        buf.push({ cycle: totalCycles, v: volts, logic: logicLevel });
        if (buf.length > this.maxEdges) buf.shift();
    }

    // Record continuous analog voltages (e.g., potentiometer, RC filter, sensor output)
    recordAnalogSample(channel, volts, totalCycles) {
        const buf = this.analogSamples[channel];
        if (buf.length > 0 && Math.abs(buf[buf.length - 1].v - volts) < 0.005) return;
        buf.push({ cycle: totalCycles, v: volts });
        if (buf.length > this.maxEdges) buf.shift();
    }

    /**
     * Query a time window [startCycle, endCycle] for your Oscilloscope Canvas.
     * Returns exact step-function points ready to draw with ctx.lineTo().
     */
    getDigitalWindow(pin, startCycle, endCycle) {
        const buf = this.digitalEdges[pin];
        if (buf.length === 0) {
            return [{ us: startCycle / 16, v: 0 }, { us: endCycle / 16, v: 0 }];
        }

        // Binary search for last edge at or before startCycle
        let lo = 0, hi = buf.length - 1, startIdx = 0;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (buf[mid].cycle <= startCycle) { startIdx = mid; lo = mid + 1; }
            else { hi = mid - 1; }
        }

        const points = [{ us: startCycle / 16, v: buf[startIdx].v }];
        for (let i = startIdx + 1; i < buf.length; i++) {
            const edge = buf[i];
            if (edge.cycle > endCycle) break;
            const us = edge.cycle / 16;
            // Square-wave vertical transition: hold previous voltage until edge.cycle, then jump
            points.push({ us, v: points[points.length - 1].v });
            points.push({ us, v: edge.v });
        }
        points.push({ us: endCycle / 16, v: points[points.length - 1].v });
        return points;
    }

    /**
     * Automatic hardware measurement helper (Frequency, Duty Cycle, Pulse Width)
     */
    measureChannel(pin, windowCycles = 1_600_000) {
        const buf = this.digitalEdges[pin];
        if (buf.length < 3) return { freqHz: 0, dutyPercent: buf.length ? (buf[buf.length - 1].v > 2.5 ? 100 : 0) : 0 };

        const latestCycle = buf[buf.length - 1].cycle;
        const minCycle = latestCycle - windowCycles;

        let risingEdges = [];
        let highCycles = 0;

        for (let i = 1; i < buf.length; i++) {
            if (buf[i].cycle < minCycle) continue;
            const dt = buf[i].cycle - buf[i - 1].cycle;
            if (buf[i - 1].v > 2.5) highCycles += dt;
            if (buf[i - 1].v <= 2.5 && buf[i].v > 2.5) risingEdges.push(buf[i].cycle);
        }

        if (risingEdges.length < 2) {
            return { freqHz: 0, dutyPercent: buf[buf.length - 1].v > 2.5 ? 100 : 0 };
        }

        const periodCycles = (risingEdges[risingEdges.length - 1] - risingEdges[0]) / (risingEdges.length - 1);
        const spanCycles = buf[buf.length - 1].cycle - Math.max(minCycle, buf[0].cycle);
        return {
            freqHz: +(16_000_000 / periodCycles).toFixed(2),
            dutyPercent: +((highCycles / spanCycles) * 100).toFixed(1),
        };
    }
}