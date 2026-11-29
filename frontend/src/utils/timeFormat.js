// Decimal hours HH:MM for display
export function decimalToHHMM(decimal){
    if (decimal === null || decimal === undefined || isNaN(decimal)) return '-';
    const totalMinutes = Math.round(parseFloat(decimal) * 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return  `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

// HH:MM -> Decimal (When saving edits)
export function hhmmToDecimal(hhmm){
    if (!hhmm || !hhmm.includes(':')) return 0;
    const [h, m] = hhmm.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return 0;
    return parseFloat((h + m / 60).toFixed(4));
}

//Validate HH:MM input format
export function isValidHHMM(value) {
    return /^\d{1,3}:\d{2}$/.test(value);
}