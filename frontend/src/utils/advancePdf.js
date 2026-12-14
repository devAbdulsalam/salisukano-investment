import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateWat, nowWat } from './watDate';
import { COMPANY_NAME, drawCompanyAddress } from './letterhead';

const MARGIN = 14;
// Space reserved at the bottom of the last page for the sign-off block
const SIGNOFF_HEIGHT = 30;

// Built-in PDF fonts cannot draw the naira sign
const money = (v) =>
	(Number(v) || 0).toLocaleString('en-NG', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
const signed = (v) => `${v < 0 ? '-' : ''}${money(Math.abs(v))}`;

const drawHeader = (doc, { logo, title }) => {
	const pw = doc.internal.pageSize.getWidth();
	if (logo) doc.addImage(logo, 'PNG', MARGIN, 10, 25, 25);

	doc.setTextColor(0);
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(16);
	doc.text(COMPANY_NAME.toUpperCase(), pw / 2, 18, { align: 'center' });
	drawCompanyAddress(doc, pw / 2);

	doc.setFont('helvetica', 'normal');
	doc.setFontSize(10);
	doc.text('08023239018', pw - MARGIN, 22, { align: 'right' });
	doc.text('08067237273', pw - MARGIN, 26, { align: 'right' });

	// Title bar
	doc.setLineWidth(0.4);
	doc.line(MARGIN, 40, pw - MARGIN, 40);
	doc.setFillColor(0);
	doc.rect(pw / 2 - 40, 35, 80, 10, 'F');
	doc.setTextColor(255);
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(12);
	doc.text(title, pw / 2, 41.8, { align: 'center' });
	doc.setTextColor(0);
};

const drawSignOff = (doc, y, seal) => {
	const colW = 70;
	const x = MARGIN;
	const lineY = y + 14;

	// Authorized signature image, sitting on the signature line.
	// The PNG is square with the ink in its middle ~40%, so offset it upward.
	if (seal) {
		const size = 40;
		try {
			// doc.addImage(seal, 'PNG', x + (colW - size) / 2, lineY - 26, size, size, undefined, 'FAST');
			doc.addImage(
				seal,
				'PNG',
				x + (colW - size) / 3,
				lineY - 26,
				size,
				size,
				undefined,
				'FAST',
			);
		} catch (error) {
			console.log('Seal image skipped:', error.message);
		}
	}

	doc.setLineWidth(0.4);
	doc.line(x, lineY, x + colW, lineY);
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(10);
	doc.text('Authorized Signature', x, lineY + 5);
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(9);
	doc.text("For: Salisu Kano Int'l Ltd", x, lineY + 9.5);
};

const drawPageFooters = (doc) => {
	const pw = doc.internal.pageSize.getWidth();
	const ph = doc.internal.pageSize.getHeight();
	const pages = doc.getNumberOfPages();
	for (let i = 1; i <= pages; i += 1) {
		doc.setPage(i);
		doc.setDrawColor(200);
		doc.setLineWidth(0.2);
		doc.line(MARGIN, ph - 12, pw - MARGIN, ph - 12);
		doc.setDrawColor(0);
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(8);
		doc.setTextColor(110);
		doc.text(`Generated ${nowWat('d MMM yyyy, HH:mm')} (WAT)`, MARGIN, ph - 7);
		doc.text(`Page ${i} of ${pages}`, pw - MARGIN, ph - 7, { align: 'right' });
		doc.setTextColor(0);
	}
};

/**
 * Build the advance account statement PDF.
 * @param {object} opts
 * @param {object} opts.customer      { name }
 * @param {Array}  opts.transactions  sorted ascending by date
 * @param {number} opts.balance       closing balance of the statement
 * @param {string} opts.logo          base64 PNG data URL
 * @param {object} [opts.period]      { label, opening } when filtered by date;
 *                                    omitted for the full account history
 */
export const buildAdvancePdf = ({
	customer,
	transactions,
	balance,
	logo,
	seal,
	period,
}) => {
	const doc = new jsPDF('p', 'mm', 'a4');
	const pw = doc.internal.pageSize.getWidth();
	const ph = doc.internal.pageSize.getHeight();
	const title = 'ADVANCE ACCOUNT STATEMENT';

	drawHeader(doc, { logo, title });

	const totalDebit = transactions.reduce(
		(s, t) => s + (Number(t.debit) || 0),
		0,
	);
	const totalCredit = transactions.reduce(
		(s, t) => s + (Number(t.credit) || 0),
		0,
	);
	const first = transactions[0]?.date;
	const last = transactions[transactions.length - 1]?.date;

	// ── Account summary ──
	let y = 53;
	const row = (label, value, x, valueX) => {
		doc.setFont('helvetica', 'bold');
		doc.text(label, x, y);
		doc.setFont('helvetica', 'normal');
		doc.text(value, valueX, y);
	};
	doc.setFontSize(10);
	row('Company:', customer?.name || '-', MARGIN, MARGIN + 22);
	const RX = pw - 78; // right column label x
	const RV = pw - 46; // right column value x
	row('Date:', nowWat('d MMM yyyy'), RX, RV);
	y += 6;
	const allTime = first
		? `${formatDateWat(first, 'd MMM yyyy')} - ${formatDateWat(last, 'd MMM yyyy')}`
		: 'All time';
	row('Period:', period?.label || allTime, MARGIN, MARGIN + 22);
	const creditCount = transactions.filter((t) => Number(t.credit) > 0).length;
	const debitCount = transactions.filter((t) => Number(t.debit) > 0).length;
	row('Credit Entries:', creditCount.toLocaleString(), RX, RV);
	y += 6;

	// Row 3: opening (filtered) or balance (all time) + debit entries
	const side = (v) => (v >= 0 ? 'Credit' : 'Debit');
	row('Debit Entries:', debitCount.toLocaleString(), RX, RV);
	if (period) {
		row(
			'Opening:',
			`NGN ${signed(period.opening)} (${side(period.opening)})`,
			MARGIN,
			MARGIN + 22,
		);
		y += 6;
	}
	row(
		period ? 'Closing:' : 'Balance:',
		`NGN ${signed(balance)} (${side(balance)})`,
		MARGIN,
		MARGIN + 22,
	);

	// ── Ledger table ──
	autoTable(doc, {
		startY: y + 6,
		margin: { top: 50, bottom: 18, left: MARGIN, right: MARGIN },
		head: [
			[
				'#',
				'Date',
				'Description',
				'Debit (NGN)',
				'Credit (NGN)',
				'Balance (NGN)',
			],
		],
		body: [
			...(period
				? [
						[
							'',
							'',
							'Opening balance brought forward',
							'',
							'',
							signed(period.opening),
						],
					]
				: []),
			...transactions.map((t, i) => [
				i + 1,
				formatDateWat(t.date, 'dd/MM/yyyy'),
				[t.description, t.remark].filter(Boolean).join(' - ') || '-',
				t.debit > 0 ? money(t.debit) : '-',
				t.credit > 0 ? money(t.credit) : '-',
				signed(Number(t.balance) || 0),
			]),
		],
		foot: [
			[
				'',
				'',
				'CLOSING BALANCE',
				money(totalDebit),
				money(totalCredit),
				signed(balance),
			],
		],
		showFoot: 'lastPage',
		theme: 'grid',
		styles: {
			fontSize: 8.5,
			cellPadding: 2.5,
			lineColor: [0, 0, 0],
			lineWidth: 0.2,
			textColor: [0, 0, 0],
		},
		headStyles: { fillColor: [255, 255, 255], textColor: 0, fontStyle: 'bold' },
		footStyles: { fillColor: [255, 255, 255], textColor: 0, fontStyle: 'bold' },
		columnStyles: {
			0: { cellWidth: 9, halign: 'center' },
			1: { cellWidth: 22 },
			2: { cellWidth: 'auto' },
			3: { cellWidth: 28, halign: 'right' },
			4: { cellWidth: 28, halign: 'right' },
			5: { cellWidth: 30, halign: 'right' },
		},
		didParseCell: (data) => {
			const { section, column, row: r, cell } = data;
			if (section === 'foot' && column.index >= 3) cell.styles.halign = 'right';
			if (period && section === 'body' && r.index === 0) {
				// Opening balance row
				cell.styles.fontStyle = 'italic';
				return;
			}
			if (section === 'head') return;
			const hasValue = cell.raw !== '-' && cell.raw !== '';
			if (column.index === 3 && (hasValue || section === 'foot')) {
				// Debit: strong red
				cell.styles.textColor = [185, 28, 28];
				cell.styles.fontStyle = 'bold';
			}
			if (column.index === 4 && (hasValue || section === 'foot')) {
				// Credit: strong green
				cell.styles.textColor = [21, 128, 61];
				cell.styles.fontStyle = 'bold';
			}
			if (column.index === 5 && String(cell.raw).startsWith('-')) {
				cell.styles.textColor = [185, 28, 28];
			}
		},
		didDrawPage: (data) => {
			if (data.pageNumber > 1) drawHeader(doc, { logo, title });
		},
	});

	// ── Sign-off footer (signature + date), kept together on the last page ──
	let signY = doc.lastAutoTable.finalY + 12;
	if (signY + SIGNOFF_HEIGHT > ph - 16) {
		doc.addPage();
		drawHeader(doc, { logo, title });
		signY = 55;
	} else {
		// sit the block at the bottom of the page when there is room
		signY = Math.max(signY, ph - 16 - SIGNOFF_HEIGHT);
	}
	drawSignOff(doc, signY, seal);
	drawPageFooters(doc);

	return doc;
};

export const advancePdfFileName = (customer, suffix) =>
	`${(customer?.name || 'company').replace(/[^\w-]+/g, '-')}-advance-${(
		suffix || nowWat('yyyy-MM-dd')
	).replace(/[^\w-]+/g, '-')}.pdf`;
