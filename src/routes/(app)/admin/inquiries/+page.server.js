import {
	loadScopedInquiries,
	updateInquiryStatusAction,
	deleteInquiryAction
} from '#lib/server/inquiries.js';

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	return loadScopedInquiries(event, { adminOnly: true });
}

/** @type {import('./$types').Actions} */
export const actions = {
	updateStatus: async (event) => updateInquiryStatusAction(event, { adminOnly: true }),
	delete: async (event) => deleteInquiryAction(event, { adminOnly: true })
};
