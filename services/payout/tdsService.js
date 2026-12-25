const computeTds = ({ amountPaise, percent, noPanPercent, hasPan, thresholdPaise = 0, paidThisFyPaise = 0 }) => {
    const rate = hasPan ? percent : Math.max(percent, noPanPercent);
    const after = paidThisFyPaise + amountPaise;
    let taxablePaise = 0;
    if (paidThisFyPaise >= thresholdPaise) taxablePaise = amountPaise;
    else if (after > thresholdPaise) taxablePaise = after;
    const tdsPaise = Math.min(amountPaise, Math.round((taxablePaise * Math.round(rate * 100)) / 10000));
    return { tdsPaise, netPaise: amountPaise - tdsPaise, tdsPercent: rate, taxablePaise };
};

const financialYearOf = (date, offsetMs = 5.5 * 3600 * 1000) => {
    const shifted = new Date(date.getTime() + offsetMs);
    const year = shifted.getUTCFullYear();
    const start = shifted.getUTCMonth() >= 3 ? year : year - 1;
    return `${start}-${String(start + 1).slice(-2)}`;
};

module.exports = { computeTds, financialYearOf };
