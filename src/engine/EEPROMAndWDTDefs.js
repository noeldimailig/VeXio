// ATmega328P EEPROM & Watchdog Timer Register Addresses (Datasheet Section 36)
export const EEPROM_WDT_REG = Object.freeze({
    // 1KB EEPROM Control & Data Registers
    EECR: 0x3F,
    EEDR: 0x40,
    EEARL: 0x41,
    EEARH: 0x42,

    // MCU Status & Watchdog Timer Control Registers
    MCUSR: 0x54,
    WDTCSR: 0x60,
});

// ATmega328P Interrupt Vector Numbers (Datasheet Table 12-6)
export const EEPROM_WDT_VECTORS = Object.freeze({
    WDT: 7,  // Watchdog Time-out Interrupt
    EE_READY: 23, // EEPROM Ready Interrupt
});