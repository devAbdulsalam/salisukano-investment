import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import formatDate from '../hooks/formatDate.js';
import capitalizeText from '../hooks/CapitalizeText.js';

const MARGIN = 14;
const BRAND = [37, 99, 235];
const INK = [17, 24, 39];
const MUTED = [107, 114, 128];
const LINE = [229, 231, 235];
const SOFT = [243, 246, 252];
const FOOTER_HEIGHT = 22;

// The built-in PDF fonts cannot draw the naira sign or emoji.
const plain = (text) =>
	String(text ?? '')
		.replace(/[^\x20-\x7E]/g, '')
		.replace(/\s+/g, ' ')
		.trim();

const money = (value) =>
	(Number(value) || 0).toLocaleString('en-NG', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});

const number = (value) => (Number(value) || 0).toLocaleString('en-NG');

const addImageSafely = (doc, image, ...box) => {
	if (!image) return;
	try {
		doc.addImage(image, ...box);
	} catch (error) {
		console.log('Receipt image skipped:', error.message);
	}
};

const drawHeader = (doc, { shop, data, images, right }) => {
	// Logo keeps its own proportions instead of being stretched.
	addImageSafely(doc, images.logo, 'JPEG', MARGIN, 12, 21, 24);

	const textX = images.logo ? MARGIN + 26 : MARGIN;
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(13);
	doc.setTextColor(...INK);
	doc.text(plain(shop.shopName), textX, 17);

	doc.setFont('helvetica', 'normal');
	doc.setFontSize(8.5);
	doc.setTextColor(...MUTED);
	let y = 22;
	String(shop.address || '')
		.split('/n/')
		.map(plain)
		.filter(Boolean)
		.forEach((line) => {
			doc.text(line, textX, y);
			y += 4;
		});
	doc.text(plain(shop.email), textX, y);
	y += 4.5;

	let contactX = textX;
	[
		[images.phone, shop.phone],
		[images.whatsapp, shop.whatsapp],
	].forEach(([icon, value]) => {
		if (!value) return;
		if (icon) {
			addImageSafely(doc, icon, 'PNG', contactX, y - 2.8, 3.4, 3.4);
			contactX += 4.6;
		}
		doc.text(plain(value), contactX, y);
		contactX += doc.getTextWidth(plain(value)) + 6;
	});

	doc.setFont('helvetica', 'bold');
	doc.setFontSize(22);
	doc.setTextColor(...BRAND);
	doc.text('RECEIPT', right, 20, { align: 'right' });

	const invoice = data?.invoice;
	const vehicle = invoice?.credits?.find((c) => c.vehicleNumber)?.vehicleNumber;
	const meta = [
		['Date', formatDate(invoice?.date || data?.credit?.date)],
		['Vehicle', vehicle ? plain(vehicle).toUpperCase() : 'N/A'],
	];
	if (invoice?._id) {
		meta.push(['Ref', `#${String(invoice._id).slice(-6).toUpperCase()}`]);
	}
	doc.setFontSize(9);
	let metaY = 27;
	meta.forEach(([label, value]) => {
		doc.setFont('helvetica', 'bold');
		doc.setTextColor(...INK);
		doc.text(String(value), right, metaY, { align: 'right' });
		const valueWidth = doc.getTextWidth(String(value));
		doc.setFont('helvetica', 'normal');
		doc.setTextColor(...MUTED);
		doc.text(`${label}:`, right - valueWidth - 2, metaY, { align: 'right' });
		metaY += 5;
	});

	const bottom = Math.max(y, metaY - 5, 36) + 5;
	doc.setDrawColor(...BRAND);
	doc.setLineWidth(0.6);
	doc.line(MARGIN, bottom, right, bottom);
	return bottom;
};

const drawParty = (doc, { label, name, phone, x, y, width }) => {
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(7.5);
	doc.setTextColor(...MUTED);
	doc.text(label, x, y);

	doc.setFontSize(11);
	doc.setTextColor(...INK);
	const lines = doc.splitTextToSize(plain(name).toUpperCase() || '-', width);
	doc.text(lines, x, y + 6);

	let bottom = y + 6 + (lines.length - 1) * 5;
	if (phone) {
		doc.setFont('helvetica', 'normal');
		doc.setFontSize(9);
		doc.setTextColor(...MUTED);
		bottom += 5;
		doc.text(plain(phone), x, bottom);
	}
	return bottom;
};

const drawSectionTitle = (doc, title, y) => {
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(10);
	doc.setTextColor(...INK);
	doc.text(title, MARGIN, y);
};

const tableDefaults = {
	theme: 'plain',
	margin: { left: MARGIN, right: MARGIN, bottom: FOOTER_HEIGHT + 4 },
	styles: {
		font: 'helvetica',
		fontSize: 9,
		textColor: INK,
		cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 },
		lineColor: LINE,
		lineWidth: { bottom: 0.2 },
	},
	headStyles: {
		fillColor: BRAND,
		textColor: [255, 255, 255],
		fontStyle: 'bold',
		fontSize: 8.5,
		lineWidth: 0,
	},
	footStyles: {
		fillColor: SOFT,
		textColor: INK,
		fontStyle: 'bold',
		lineWidth: 0,
	},
	alternateRowStyles: { fillColor: [250, 251, 253] },
	showFoot: 'lastPage',
};

// Head/foot cells do not inherit column alignment, so set it per cell.
const alignCells = (aligns) => (hook) => {
	const align = aligns[hook.column.index];
	if (align) hook.cell.styles.halign = align;
};

const drawFooter = (doc, { shop, right }) => {
	const pages = doc.getNumberOfPages();
	const pageHeight = doc.internal.pageSize.getHeight();
	const centre = doc.internal.pageSize.getWidth() / 2;

	for (let page = 1; page <= pages; page += 1) {
		doc.setPage(page);
		const top = pageHeight - FOOTER_HEIGHT;
		doc.setDrawColor(...LINE);
		doc.setLineWidth(0.2);
		doc.line(MARGIN, top, right, top);

		doc.setFont('helvetica', 'bold');
		doc.setFontSize(9.5);
		doc.setTextColor(...INK);
		doc.text('Thank you for doing business with us', centre, top + 6, {
			align: 'center',
		});

		doc.setFont('helvetica', 'normal');
		doc.setFontSize(7.5);
		doc.setTextColor(...MUTED);
		if (shop.shopUrl) {
			doc.text(plain(shop.shopUrl), centre, top + 10.5, { align: 'center' });
		}
		if (shop.dev?.name) {
			doc.text(
				`Powered by ${plain(shop.dev.name)} | ${plain(shop.dev.email)}`,
				MARGIN,
				top + 15.5
			);
		}
		doc.text(`Page ${page} of ${pages}`, right, top + 15.5, {
			align: 'right',
		});
	}
};

/**
 * Build the creditor receipt PDF.
 *
 * @param {object} options
 * @param {object} options.data    Response of GET /creditors/:creditId/credit
 * @param {object} options.shop    Shop details (name, address, contacts, dev)
 * @param {object} options.images  Base64 images: { logo, phone, whatsapp }
 * @returns {jsPDF}
 */
export const buildCreditReceipt = ({ data, shop, images = {} }) => {
	const doc = new jsPDF({ unit: 'mm', format: 'a4' });
	const pageWidth = doc.internal.pageSize.getWidth();
	const pageHeight = doc.internal.pageSize.getHeight();
	const right = pageWidth - MARGIN;
	const invoice = data?.invoice || {};

	let y = drawHeader(doc, { shop, data, images, right });

	// Creditor on the left, company supplied on the right.
	const columnWidth = (right - MARGIN) / 2 - 6;
	const partyTop = y + 9;
	const creditorBottom = drawParty(doc, {
		label: 'CREDITOR',
		name: data?.creditor?.name,
		phone: data?.creditor?.phone,
		x: MARGIN,
		y: partyTop,
		width: columnWidth,
	});
	const companyBottom = data?.company?.name
		? drawParty(doc, {
				label: 'COMPANY',
				name: data.company.name,
				phone: data.company.phone,
				x: pageWidth / 2 + 6,
				y: partyTop,
				width: columnWidth,
		  })
		: partyTop;
	y = Math.max(creditorBottom, companyBottom) + 11;

	// Materials supplied
	const materials = (invoice.credits || []).flatMap((c) => c.materials || []);
	drawSectionTitle(doc, 'Materials Supplied', y);
	const materialAligns = { 0: 'center', 2: 'right', 3: 'right', 4: 'right' };
	autoTable(doc, {
		...tableDefaults,
		startY: y + 3,
		head: [['#', 'Item', 'Qty', 'Rate (NGN)', 'Amount (NGN)']],
		body: materials.length
			? materials.map((item, index) => [
					index + 1,
					capitalizeText(plain(item.product)),
					number(item.qty),
					money(item.rate),
					money(item.qty * item.rate),
			  ])
			: [['', 'No materials recorded', '', '', '']],
		foot: materials.length
			? [
					[
						'',
						'Total',
						number(materials.reduce((sum, m) => sum + (Number(m.qty) || 0), 0)),
						'',
						money(materials.reduce((sum, m) => sum + m.qty * m.rate, 0)),
					],
			  ]
			: undefined,
		columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 28 }, 3: { cellWidth: 36 }, 4: { cellWidth: 40 } },
		didParseCell: alignCells(materialAligns),
	});
	y = doc.lastAutoTable.finalY;

	// Deposits already paid against this invoice
	const debits = invoice.debits || [];
	if (debits.length > 0) {
		if (y + 30 > pageHeight - FOOTER_HEIGHT) {
			doc.addPage();
			y = MARGIN;
		}
		drawSectionTitle(doc, 'Less: Deposits', y + 11);
		autoTable(doc, {
			...tableDefaults,
			startY: y + 14,
			head: [['#', 'Description', 'Date', 'Amount (NGN)']],
			body: debits.map((d, index) => [
				index + 1,
				capitalizeText(plain(d.description || d.remark)) || '-',
				formatDate(d.date),
				money(d.total),
			]),
			columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 36 }, 3: { cellWidth: 40 } },
			didParseCell: alignCells({ 0: 'center', 3: 'right' }),
		});
		y = doc.lastAutoTable.finalY;
	}

	// Summary
	const boxWidth = 82;
	const boxHeight = 31;
	if (y + 8 + boxHeight > pageHeight - FOOTER_HEIGHT - 2) {
		doc.addPage();
		y = MARGIN;
	}
	const boxX = right - boxWidth;
	const boxY = y + 8;
	const labelX = boxX + 4;
	const valueX = right - 4;

	doc.setDrawColor(...LINE);
	doc.setLineWidth(0.2);
	doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 1.5, 1.5, 'S');

	doc.setFontSize(9.5);
	[
		['Total Credit', invoice.totalCredits],
		['Less Deposits', invoice.totalDebits],
	].forEach(([label, value], index) => {
		const rowY = boxY + 7 + index * 6.5;
		doc.setFont('helvetica', 'normal');
		doc.setTextColor(...MUTED);
		doc.text(label, labelX, rowY);
		doc.setTextColor(...INK);
		doc.text(`NGN ${money(value)}`, valueX, rowY, { align: 'right' });
	});

	doc.setFillColor(...BRAND);
	doc.roundedRect(boxX, boxY + 19, boxWidth, 12, 1.5, 1.5, 'F');
	doc.rect(boxX, boxY + 19, boxWidth, 3, 'F'); // square off the top corners
	doc.setFont('helvetica', 'bold');
	doc.setFontSize(11);
	doc.setTextColor(255, 255, 255);
	doc.text('Balance', labelX, boxY + 26.8);
	doc.text(`NGN ${money(invoice.total)}`, valueX, boxY + 26.8, {
		align: 'right',
	});

	drawFooter(doc, { shop, right });
	return doc;
};

export const creditReceiptFileName = (data) => {
	const name = plain(data?.creditor?.name).toUpperCase() || 'CREDITOR';
	const date = formatDate(data?.invoice?.date || data?.credit?.date);
	return `${name} ${date} receipt.pdf`;
};
