import Compressor from 'compressorjs';

/**
 * Compresses an image file client-side before upload.
 * @param {File} file
 * @returns {Promise<File | Blob>}
 */
export function compressPropertyImage(file) {
	return new Promise((resolve, reject) => {
		new Compressor(file, {
			quality: 0.6,
			maxWidth: 1920,
			maxHeight: 1080,
			convertSize: 500000,
			success(result) {
				resolve(result);
			},
			error(err) {
				reject(err);
			}
		});
	});
}
