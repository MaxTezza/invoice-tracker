// js/charts.js

/**
 * Generate a responsive SVG Donut Chart representing Invoice Status Distribution
 * @param {Array<Object>} invoices List of invoices
 * @param {HTMLElement} container Parent element to inject SVG into
 */
export function renderStatusDonutChart(invoices, container) {
  container.innerHTML = '';
  
  if (!invoices || invoices.length === 0) {
    container.innerHTML = '<div class="chart-empty">No data available</div>';
    return;
  }

  // Count by status
  const counts = { Paid: 0, Sent: 0, Overdue: 0, Draft: 0, Cancelled: 0 };
  let totalCount = 0;
  
  invoices.forEach(inv => {
    const status = inv.status || 'Draft';
    if (counts[status] !== undefined) {
      counts[status]++;
      totalCount++;
    }
  });

  if (totalCount === 0) {
    container.innerHTML = '<div class="chart-empty">No status data available</div>';
    return;
  }

  const statuses = Object.keys(counts).filter(k => counts[k] > 0);
  
  // Theme colors matching CSS variables
  const colorMap = {
    Paid: 'var(--color-success)',
    Sent: 'var(--color-info)',
    Overdue: 'var(--color-danger)',
    Draft: 'var(--color-neutral)',
    Cancelled: 'var(--color-muted)'
  };

  // SVG parameters
  const size = 200;
  const center = size / 2;
  const radius = 70;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;
  
  let currentAngle = -Math.PI / 2; // Start at 12 o'clock
  let cumulativePercent = 0;
  
  let pathsHTML = '';
  let legendHTML = '<div class="chart-legend">';

  statuses.forEach(status => {
    const count = counts[status];
    const percentage = count / totalCount;
    const strokeDasharray = percentage * circumference;
    const strokeDashoffset = circumference - strokeDasharray;
    const rotation = cumulativePercent * 360;
    
    // Draw using stroke-dasharray and stroke-dashoffset on a circle
    pathsHTML += `
      <circle 
        cx="${center}" 
        cy="${center}" 
        r="${radius}" 
        fill="transparent" 
        stroke="${colorMap[status]}" 
        stroke-width="${strokeWidth}" 
        stroke-dasharray="${circumference}" 
        stroke-dashoffset="${strokeDashoffset}" 
        transform="rotate(${rotation - 90} ${center} ${center})"
        style="transition: stroke-dashoffset 0.8s ease; transform-origin: center;"
        class="donut-segment"
        data-status="${status}"
        data-percent="${Math.round(percentage * 100)}%"
      />
    `;
    
    cumulativePercent += percentage;
    
    legendHTML += `
      <div class="legend-item" style="--legend-color: ${colorMap[status]}">
        <span class="legend-dot"></span>
        <span class="legend-label">${status}</span>
        <span class="legend-value">${count} (${Math.round(percentage * 100)}%)</span>
      </div>
    `;
  });
  
  legendHTML += '</div>';

  const svgHTML = `
    <div class="donut-chart-wrapper">
      <svg width="100%" height="100%" viewBox="0 0 ${size} ${size}" class="donut-svg">
        ${pathsHTML}
        <circle cx="${center}" cy="${center}" r="${radius - strokeWidth / 2 - 2}" fill="var(--color-card)" />
        <g class="donut-text" transform="translate(${center}, ${center})">
          <text text-anchor="middle" dy="-5" class="donut-text-count" fill="var(--color-text-main)" font-size="24" font-weight="bold">${totalCount}</text>
          <text text-anchor="middle" dy="15" class="donut-text-label" fill="var(--color-text-muted)" font-size="10" letter-spacing="1">INVOICES</text>
        </g>
      </svg>
      ${legendHTML}
    </div>
  `;
  
  container.innerHTML = svgHTML;
  
  // Interactive Hover Behavior
  const segments = container.querySelectorAll('.donut-segment');
  const countText = container.querySelector('.donut-text-count');
  const labelText = container.querySelector('.donut-text-label');
  
  segments.forEach(seg => {
    seg.addEventListener('mouseenter', () => {
      const status = seg.getAttribute('data-status');
      const percent = seg.getAttribute('data-percent');
      if (countText && labelText) {
        countText.textContent = percent;
        labelText.textContent = status.toUpperCase();
        labelText.style.fill = `var(--color-${status.toLowerCase() === 'draft' ? 'neutral' : status.toLowerCase() === 'cancelled' ? 'muted' : status.toLowerCase() === 'sent' ? 'info' : status.toLowerCase() === 'paid' ? 'success' : 'danger'})`;
      }
      seg.style.strokeWidth = `${strokeWidth + 4}px`;
    });
    
    seg.addEventListener('mouseleave', () => {
      if (countText && labelText) {
        countText.textContent = totalCount;
        labelText.textContent = 'INVOICES';
        labelText.style.fill = 'var(--color-text-muted)';
      }
      seg.style.strokeWidth = `${strokeWidth}px`;
    });
  });
}

/**
 * Generate a responsive SVG Bar Chart representing monthly billed revenue and collected payments
 * @param {Array<Object>} invoices List of invoices
 * @param {HTMLElement} container Parent element
 * @param {string} symbol Currency symbol ($)
 */
export function renderMonthlyRevenueChart(invoices, container, symbol = '$') {
  container.innerHTML = '';

  if (!invoices || invoices.length === 0) {
    container.innerHTML = '<div class="chart-empty">No revenue data available</div>';
    return;
  }

  // Get last 6 months list
  const monthsData = [];
  const today = new Date();
  
  for (let i = 5; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; // YYYY-MM
    const monthLabel = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
    monthsData.push({
      key: monthKey,
      label: monthLabel,
      billed: 0,
      paid: 0
    });
  }

  // Calculate totals per month key
  invoices.forEach(inv => {
    if (inv.status === 'Cancelled') return;
    
    const issueMonth = inv.issueDate.substring(0, 7); // YYYY-MM
    const matchingMonth = monthsData.find(m => m.key === issueMonth);
    
    if (matchingMonth) {
      matchingMonth.billed += parseFloat(inv.total || 0);
      
      // Calculate paid from payments log (only count payments received in that issue month for invoice or all payments?)
      // Actually, let's count payments *logged in that month* to show accurate cashflow.
      if (inv.payments) {
        inv.payments.forEach(pay => {
          const payMonth = pay.date.substring(0, 7);
          const matchPayMonth = monthsData.find(m => m.key === payMonth);
          if (matchPayMonth) {
            matchPayMonth.paid += parseFloat(pay.amount || 0);
          }
        });
      }
    }
  });

  // Find max value to scale chart
  let maxAmount = 1000; // minimum scale
  monthsData.forEach(m => {
    if (m.billed > maxAmount) maxAmount = m.billed;
    if (m.paid > maxAmount) maxAmount = m.paid;
  });

  // Round maxAmount to a nice increment (e.g. next 1000 or 5000)
  const order = Math.pow(10, Math.floor(Math.log10(maxAmount)));
  const step = order / 2;
  maxAmount = Math.ceil(maxAmount / step) * step;

  // SVG Config
  const width = 500;
  const height = 220;
  const paddingLeft = 50;
  const paddingRight = 15;
  const paddingTop = 20;
  const paddingBottom = 30;
  
  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;
  
  // Y-axis grid lines (4 lines)
  let yAxisHTML = '';
  const divisions = 4;
  for (let i = 0; i <= divisions; i++) {
    const val = (maxAmount / divisions) * i;
    const y = paddingTop + chartHeight - (val / maxAmount) * chartHeight;
    const displayVal = val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val.toFixed(0);
    
    yAxisHTML += `
      <line x1="${paddingLeft}" y1="${y}" x2="${width - paddingRight}" y2="${y}" stroke="var(--color-border)" stroke-dasharray="4" />
      <text x="${paddingLeft - 8}" y="${y + 4}" text-anchor="end" fill="var(--color-text-muted)" font-size="10">${symbol}${displayVal}</text>
    `;
  }

  // Draw columns/bars
  const numMonths = monthsData.length;
  const barSpacing = chartWidth / numMonths;
  const groupWidth = barSpacing * 0.7;
  const singleBarWidth = groupWidth * 0.45;
  
  let barsHTML = '';
  let xLabelsHTML = '';
  
  monthsData.forEach((m, idx) => {
    const xCenter = paddingLeft + (idx * barSpacing) + (barSpacing / 2);
    const xBilled = xCenter - (groupWidth / 2);
    const xPaid = xBilled + singleBarWidth + 4; // gap of 4px between double bars
    
    const billedHeight = (m.billed / maxAmount) * chartHeight;
    const paidHeight = (m.paid / maxAmount) * chartHeight;
    
    const yBilled = paddingTop + chartHeight - billedHeight;
    const yPaid = paddingTop + chartHeight - paidHeight;
    
    barsHTML += `
      <!-- Billed Bar (Indigo) -->
      <rect 
        x="${xBilled}" 
        y="${yBilled}" 
        width="${singleBarWidth}" 
        height="${billedHeight}" 
        fill="var(--color-primary)" 
        rx="3" 
        class="chart-bar" 
        data-val="${symbol}${m.billed.toFixed(2)}"
        data-label="Billed in ${m.label}"
      />
      <!-- Paid Bar (Emerald) -->
      <rect 
        x="${xPaid}" 
        y="${yPaid}" 
        width="${singleBarWidth}" 
        height="${paidHeight}" 
        fill="var(--color-success)" 
        rx="3" 
        class="chart-bar" 
        data-val="${symbol}${m.paid.toFixed(2)}"
        data-label="Collected in ${m.label}"
      />
    `;
    
    xLabelsHTML += `
      <text x="${xCenter}" y="${height - paddingBottom + 16}" text-anchor="middle" fill="var(--color-text-muted)" font-size="10">${m.label}</text>
    `;
  });

  const svgHTML = `
    <div class="bar-chart-container" style="position:relative;">
      <svg width="100%" height="220" viewBox="0 0 ${width} ${height}" style="overflow: visible;">
        ${yAxisHTML}
        ${barsHTML}
        ${xLabelsHTML}
        <line x1="${paddingLeft}" y1="${paddingTop + chartHeight}" x2="${width - paddingRight}" y2="${paddingTop + chartHeight}" stroke="var(--color-border)" stroke-width="1.5" />
      </svg>
      <div class="chart-tooltip" style="position: absolute; opacity: 0; pointer-events: none; background: var(--color-slate-900); color: #fff; padding: 6px 10px; border-radius: 6px; font-size: 11px; z-index: 10; box-shadow: var(--shadow-lg); transition: opacity 0.15s ease;"></div>
    </div>
    <div class="chart-legend-horizontal" style="display:flex; justify-content:center; gap: 20px; margin-top: 10px;">
      <div class="legend-item" style="--legend-color: var(--color-primary); font-size:11px; display:flex; align-items:center; gap:6px;">
        <span class="legend-dot" style="display:inline-block; width:10px; height:10px; border-radius:3px; background:var(--color-primary)"></span>
        <span fill="var(--color-text-muted)">Billed Bales</span>
      </div>
      <div class="legend-item" style="--legend-color: var(--color-success); font-size:11px; display:flex; align-items:center; gap:6px;">
        <span class="legend-dot" style="display:inline-block; width:10px; height:10px; border-radius:3px; background:var(--color-success)"></span>
        <span fill="var(--color-text-muted)">Payments Collected</span>
      </div>
    </div>
  `;

  container.innerHTML = svgHTML;

  // Tooltip mouse triggers
  const tooltip = container.querySelector('.chart-tooltip');
  const bars = container.querySelectorAll('.chart-bar');
  
  bars.forEach(bar => {
    bar.addEventListener('mousemove', (e) => {
      const val = bar.getAttribute('data-val');
      const label = bar.getAttribute('data-label');
      
      const parentRect = container.querySelector('.bar-chart-container').getBoundingClientRect();
      const left = e.clientX - parentRect.left + 10;
      const top = e.clientY - parentRect.top - 35;
      
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
      tooltip.style.opacity = '1';
      tooltip.innerHTML = `<strong>${label}</strong>: ${val}`;
    });
    
    bar.addEventListener('mouseleave', () => {
      tooltip.style.opacity = '0';
    });
  });
}
