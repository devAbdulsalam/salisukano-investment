import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import logo from '../assets/logo.png';
import { COMPANY_NAME, COMPANY_ADDRESS_LINES } from '../utils/letterhead';

/** Build the letterhead block (logo + name + address) for the captured copy. */
const buildLetterhead = (doc) => {
	const wrap = doc.createElement('div');
	wrap.setAttribute(
		'style',
		'display:flex;align-items:center;gap:16px;padding:16px 16px 12px;' +
			'margin-bottom:12px;border-bottom:2px solid #000;background:#fff;color:#000;',
	);
	const img = doc.createElement('img');
	img.src = logo;
	img.setAttribute('style', 'width:72px;height:72px;object-fit:contain;flex-shrink:0;');
	const text = doc.createElement('div');
	text.setAttribute('style', 'flex:1;text-align:center;line-height:1.35;');
	const name = doc.createElement('div');
	name.textContent = COMPANY_NAME;
	name.setAttribute(
		'style',
		'font-size:20px;font-weight:700;text-transform:uppercase;margin-bottom:4px;',
	);
	text.appendChild(name);
	COMPANY_ADDRESS_LINES.forEach((line) => {
		const p = doc.createElement('div');
		p.textContent = line;
		p.setAttribute('style', 'font-size:13px;color:#374151;');
		text.appendChild(p);
	});
	// spacer keeps the text visually centred against the logo
	const spacer = doc.createElement('div');
	spacer.setAttribute('style', 'width:72px;flex-shrink:0;');
	wrap.append(img, text, spacer);
	return wrap;
};

export function generateRandomNumber(min = 1, max = 1000) {
	return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Example usage:

export const downloadPDF = (name) => {
	const table = document.getElementById(name);

	html2canvas(table, {
		useCORS: true,
		backgroundColor: '#ffffff',
		// Add the company letterhead to the captured copy only (not the screen),
		// unless the element already shows it (e.g. receipts with their own header).
		onclone: (clonedDoc) => {
			const el = clonedDoc.getElementById(name);
			if (!el || /Dalar Gyada/i.test(el.textContent || '')) return;
			el.insertBefore(buildLetterhead(clonedDoc), el.firstChild);
		},
	}).then((canvas) => {
		const imgData = canvas.toDataURL('image/png');
		const pdf = new jsPDF('p', 'pt', 'a4');
		// const imgWidth = 300;
		// const pageHeight = 290;
		const pageWidth = pdf.internal.pageSize.getWidth();
		const pageHeight = pdf.internal.pageSize.getHeight();
		const imgWidth = pageWidth;
		const imgHeight = (canvas.height * imgWidth) / canvas.width;
		let heightLeft = imgHeight;
		let position = 0;

		pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
		heightLeft -= pageHeight;

		while (heightLeft >= 0) {
			position = heightLeft - imgHeight;
			pdf.addPage();
			pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
			heightLeft -= pageHeight;
		}
		const randomNum = generateRandomNumber(1, 100);
		pdf.save(`${name}-${randomNum}.pdf`);
	});
};
