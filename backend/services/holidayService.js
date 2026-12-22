const {Op} = require('sequelize');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);
const { PublicHoliday, WorkSession } = require('../models');

const API_URL = 'https://openholidaysapi.org/PublicHolidays';
const max_span_days = 31;

function parseHolidays(list) {
    const days = [];
    for(const item of Array.isArray(list) ? list : []) {
        if(item.type !== 'Public' || item.nationwide === false || item.temporalScope !== 'FullDay') continue;
        const names = Array.isArray(item.name) ? item.name : [];
        const name = (names.find(n => n.language === 'EN') || names[0])?.text || 'Public holiday';

        let day = dayjs.utc(item.startDate);
        const last = dayjs.utc(item.endDate || item.startDate);
        if (!day.isValid() || !last.isValid()) continue;

        for(let i = 0; i < max_span_days && !day.isAfter(last, 'day'); i++) {
            days.push({ date: day.format('YYYY-MM-DD'), name: name.slice(0, 150) });
            day = day.add(1, 'day');
        }
    }
    return days;    
}

async function fetchYear(year) {
    const query = new URLSearchParams({
        countryIsoCode: 'LT',
        validFrom: `${year}-01-01`,
        validTo: `${year}-12-31`,
        languageIsoCode: 'EN'
    });
    const response = await fetch(`${API_URL}?${query}`,{
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10000)
    });
    if(!response.ok) throw new Error(` The holiday service answered with status ${response.status}`);
    return parseHolidays(await response.json());
}

// set isHoliday flag
async function setSessionHolidayFlag(date, isHoliday) {
    await WorkSession.update({ is_holiday: isHoliday }, { where: { work_date: date } });
}

// All holidays' date is identified
 async function holidayDateSet() {
    const rows = await PublicHoliday.findAll({
        where: { excluded: false },
        attributes: ['holiday_date'],
        raw: true 
    });
    return new Set(rows.map(row => dayjs.utc(row.holiday_date).format('YYYY-MM-DD')));
 }

 async function syncYear(year) {
    const found = await fetchYear(year);
    const stored = await PublicHoliday.findAll({
        where: { holiday_date: { [Op.between]: [`${year}-01-01`, `${year}-12-31`] } },
        attributes: ['holidayID', 'holiday_date', 'name', 'source', 'excluded']
    });
    const storedByDate = new Map(stored.map(row => [
        dayjs.utc(row.holiday_date).format('YYYY-MM-DD'), row
    ]));

    let added = 0;
    let updated = 0;
    for( const { date, name } of found ) {
        const existing = storedByDate.get(date);
        if (existing) {
            if (existing.source === 'api' && existing.name !== name) {
                await existing.update({ name });
                updated++;
            }
            continue;
        }
        await PublicHoliday.create({ holiday_date: date, name, source: 'api', excluded: false });
        await setSessionHolidayFlag(date, true);
        storedByDate.set(date, { name, source: 'api' });
        added++;
    }
    return { year, found: found.length, added, updated };
 }

 module.exports = { parseHolidays, fetchYear, syncYear, holidayDateSet, setSessionHolidayFlag };



