// js/utils.js

/**
 * Format a number as currency
 * @param {number|string} amount 
 * @param {string} symbol Currency symbol, e.g. '$', '€'
 * @returns {string} Formatted string
 */
export function formatCurrency(amount, symbol = '$') {
  const parsed = parseFloat(amount);
  if (isNaN(parsed)) return `${symbol}0.00`;
  
  // Format with thousand separators and 2 decimal points
  const formatted = parsed.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  
  return `${symbol}${formatted}`;
}

/**
 * Format date string (YYYY-MM-DD) to a human-readable format
 * @param {string} dateString 
 * @returns {string} e.g. "Jun 8, 2026"
 */
export function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString + 'T00:00:00'); // Prevent timezone shifts
  if (isNaN(date.getTime())) return dateString;
  
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

/**
 * Calculate due date based on issue date and term key
 * @param {string} issueDate YYYY-MM-DD
 * @param {string} term "Due on Receipt", "Net 15", "Net 30", "Net 60"
 * @returns {string} YYYY-MM-DD
 */
export function calculateDueDate(issueDate, term) {
  if (!issueDate) return '';
  const date = new Date(issueDate + 'T00:00:00');
  
  let daysToAdd = 0;
  if (term === 'Net 15') daysToAdd = 15;
  else if (term === 'Net 30') daysToAdd = 30;
  else if (term === 'Net 60') daysToAdd = 60;
  else if (term === 'Net 90') daysToAdd = 90;
  
  date.setDate(date.getDate() + daysToAdd);
  
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Trigger browser file download
 * @param {string} content File content string
 * @param {string} fileName Name of file to save
 * @param {string} contentType MIME type
 */
export function downloadFile(content, fileName, contentType) {
  const a = document.createElement('a');
  const file = new Blob([content], { type: contentType });
  a.href = URL.createObjectURL(file);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
}

/**
 * Convert data list to CSV string and download
 * @param {Array<Object>} rows Array of objects
 * @param {Array<string>} headers Column headers
 * @param {Array<string>} keys Keys of object corresponding to columns
 * @param {string} fileName 
 */
export function exportToCSV(rows, headers, keys, fileName) {
  let csvContent = headers.join(',') + '\n';
  
  rows.forEach(row => {
    const values = keys.map(key => {
      let val = row[key];
      if (val === undefined || val === null) val = '';
      // Clean string value from inner quotes and commas
      let cleanVal = String(val).replace(/"/g, '""');
      if (cleanVal.includes(',') || cleanVal.includes('\n') || cleanVal.includes('"')) {
        cleanVal = `"${cleanVal}"`;
      }
      return cleanVal;
    });
    csvContent += values.join(',') + '\n';
  });
  
  downloadFile(csvContent, fileName, 'text/csv;charset=utf-8;');
}

/**
 * Read local file and return Base64 string
 * @param {File} file 
 * @returns {Promise<string>}
 */
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
  });
}
