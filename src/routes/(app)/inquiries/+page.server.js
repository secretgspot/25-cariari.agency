import {
	loadScopedInquiries,
	updateInquiryStatusAction,
	deleteInquiryAction
} from '#lib/server/inquiries.js';

/** @type {import('./$types').PageServerLoad} */
export async function load(event) {
	return loadScopedInquiries(event, { adminOnly: false });
}

/** @type {import('./$types').Actions} */
export const actions = {
	updateStatus: async (event) => updateInquiryStatusAction(event, { adminOnly: false }),
	delete: async (event) => deleteInquiryAction(event, { adminOnly: false })
};
