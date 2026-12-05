// Salisu Kano International Limited letterhead, shared by all PDFs.

export const COMPANY_NAME = 'Salisu Kano International Limited';

// For HTML receipts (emoji renders fine in the browser)
export const COMPANY_ADDRESS_LINES = [
	'Block P5, No.: 1-3 Dalar Gyada Market.',
	'Opp. Hajj Camp. Traffic 🚥 By IBB Way,',
	'Kano State - Nigeria.',
];

// For jsPDF: built-in fonts cannot draw emoji
export const COMPANY_ADDRESS_LINES_PDF = [
	'Block P5, No.: 1-3 Dalar Gyada Market.',
	'Opp. Hajj Camp. Traffic Light By IBB Way,',
	'Kano State - Nigeria.',
];

/**
 * Draw the 3-line address centred under the company name (name at y=18).
 * Occupies y≈23–31, so title bars at y≥35 are unaffected.
 * Restores the font size/style that was active before the call.
 */
export const drawCompanyAddress = (doc, centerX, startY = 23, lineGap = 4) => {
	const prevSize = doc.getFontSize();
	const prevFont = doc.getFont();
	doc.setFont('helvetica', 'normal');
	doc.setFontSize(9);
	COMPANY_ADDRESS_LINES_PDF.forEach((line, i) => {
		doc.text(line, centerX, startY + i * lineGap, { align: 'center' });
	});
	doc.setFontSize(prevSize);
	doc.setFont(prevFont.fontName, prevFont.fontStyle);
};
