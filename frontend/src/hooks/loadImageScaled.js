/**
 * Load an image and return it as a PNG data URL no larger than `maxSize`
 * pixels on its longest side (transparency is kept). Large source images
 * would otherwise make jsPDF files tens of megabytes.
 */
const loadImageScaled = (src, maxSize = 600) =>
	new Promise((resolve) => {
		const img = new Image();
		img.crossOrigin = 'anonymous';
		img.onload = () => {
			const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(img.width * scale);
			canvas.height = Math.round(img.height * scale);
			canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
			resolve(canvas.toDataURL('image/png'));
		};
		img.onerror = () => resolve('');
		img.src = src;
	});

export default loadImageScaled;
