function buildAnalyticsTimeFilter(period, query, params, startIdx) {
  const {
    year = new Date().getFullYear(),
    month,
    from_date,
    to_date,
    from_month,
    from_year,
    to_month,
    to_year,
    from_quarter,
    to_quarter
  } = query;

  let idx = startIdx;
  let filterTimeClause = '';
  let timeGroupSelect = '';
  let timeGroupOrderBy = '';

  if (period === 'day') {
    if (from_date && to_date) {
      filterTimeClause += ` AND su.usage_date::date >= $${idx}::date AND su.usage_date::date <= $${idx + 1}::date`;
      params.push(from_date, to_date);
      idx += 2;
    } else {
      filterTimeClause += ` AND EXTRACT(YEAR FROM su.usage_date) = $${idx}`;
      params.push(parseInt(year));
      idx++;

      if (month && month !== 'all') {
        filterTimeClause += ` AND EXTRACT(MONTH FROM su.usage_date) = $${idx}`;
        params.push(parseInt(month));
        idx++;
      }
    }

    timeGroupSelect = `TO_CHAR(su.usage_date, 'YYYY-MM-DD') as period_key, TO_CHAR(su.usage_date, 'DD/MM/YYYY') as period_label, TO_CHAR(su.usage_date, 'YYYY-MM-DD') as sort_order`;
    timeGroupOrderBy = `ORDER BY period_key ASC`;
  } else if (period === 'month') {
    if (from_month && from_year && to_month && to_year) {
      const startMonthStr = `${from_year}-${String(from_month).padStart(2, '0')}-01`;
      const endMonthStartStr = `${to_year}-${String(to_month).padStart(2, '0')}-01`;
      filterTimeClause += ` AND su.usage_date::date >= $${idx}::date AND su.usage_date::date <= ($${idx + 1}::date + INTERVAL '1 month' - INTERVAL '1 day')`;
      params.push(startMonthStr, endMonthStartStr);
      idx += 2;
    } else {
      filterTimeClause += ` AND EXTRACT(YEAR FROM su.usage_date) = $${idx}`;
      params.push(parseInt(year));
      idx++;
    }

    timeGroupSelect = `TO_CHAR(su.usage_date, 'YYYY-MM') as period_key, 'Tháng ' || TO_CHAR(su.usage_date, 'MM/YYYY') as period_label, TO_CHAR(su.usage_date, 'YYYY-MM') as sort_order`;
    timeGroupOrderBy = `ORDER BY period_key ASC`;
  } else if (period === 'quarter') {
    if (from_quarter && from_year && to_quarter && to_year) {
      const qMonths = { '1': '01', '2': '04', '3': '07', '4': '10' };
      const startQMonth = qMonths[String(from_quarter)] || '01';
      const endQMonth = qMonths[String(to_quarter)] || '10';

      const startQDate = `${from_year}-${startQMonth}-01`;
      const endQDate = `${to_year}-${endQMonth}-01`;

      filterTimeClause += ` AND su.usage_date::date >= $${idx}::date AND su.usage_date::date <= ($${idx + 1}::date + INTERVAL '3 months' - INTERVAL '1 day')`;
      params.push(startQDate, endQDate);
      idx += 2;
    } else {
      filterTimeClause += ` AND EXTRACT(YEAR FROM su.usage_date) = $${idx}`;
      params.push(parseInt(year));
      idx++;
    }

    timeGroupSelect = `TO_CHAR(su.usage_date, 'YYYY') || '-Q' || EXTRACT(QUARTER FROM su.usage_date) as period_key, 'Quý ' || EXTRACT(QUARTER FROM su.usage_date) || '/' || TO_CHAR(su.usage_date, 'YYYY') as period_label, TO_CHAR(su.usage_date, 'YYYY') || EXTRACT(QUARTER FROM su.usage_date) as sort_order`;
    timeGroupOrderBy = `ORDER BY period_key ASC`;
  } else if (period === 'year') {
    if (from_year && to_year) {
      filterTimeClause += ` AND EXTRACT(YEAR FROM su.usage_date) >= $${idx} AND EXTRACT(YEAR FROM su.usage_date) <= $${idx + 1}`;
      params.push(parseInt(from_year), parseInt(to_year));
      idx += 2;
    } else {
      filterTimeClause += ` AND EXTRACT(YEAR FROM su.usage_date) = $${idx}`;
      params.push(parseInt(year));
      idx++;
    }

    timeGroupSelect = `TO_CHAR(su.usage_date, 'YYYY') as period_key, 'Năm ' || TO_CHAR(su.usage_date, 'YYYY') as period_label, EXTRACT(YEAR FROM su.usage_date) as sort_order`;
    timeGroupOrderBy = `ORDER BY period_key ASC`;
  } else {
    timeGroupSelect = `'Tháng ' || EXTRACT(MONTH FROM su.usage_date) as period_key, 'Tháng ' || EXTRACT(MONTH FROM su.usage_date) as period_label, EXTRACT(MONTH FROM su.usage_date) as sort_order`;
    timeGroupOrderBy = `ORDER BY sort_order ASC`;
  }

  return { filterTimeClause, timeGroupSelect, timeGroupOrderBy };
}

module.exports = { buildAnalyticsTimeFilter };
