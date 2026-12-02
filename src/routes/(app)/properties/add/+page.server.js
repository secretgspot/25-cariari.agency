/** @type {import('./$types').PageServerLoad} */
import { AuthApiError } from '@supabase/supabase-js';
import { redirect, error, fail } from '@sveltejs/kit';
import { pad } from '#lib/utils/formatters.js';
import {
	canAccessPropertyManagement,
	getAllowPrivateAccess,
	isAgentOrAdmin
} from '#lib/server/accessControl.js';

export async function load(event) {
	const supabaseClient = event.locals.supabase;
	const { user, allow_private_access } = await event.locals.getSession();

	if (!user) {
		redirect(307, '/login?redirectTo=/properties/add');
	}

	if (!canAccessPropertyManagement(user, allow_private_access)) {
		error(403, 'Property posting is currently restricted to agency agents and administrators.');
	}

	const getMsl = async () => {
		const { data: allMsls, error: err } = await supabaseClient
			.from('properties')
			.select('msl'); // Fetch all MSLs

		if (err) {
			error(400, `Failed to fetch MSLs: ${err.message}`);
		}

		const existingMslNumbers = new Set();
		if (allMsls && allMsls.length > 0) {
			for (const prop of allMsls) {
				const mslNum = Number(prop.msl.substring(3)); // Extract numeric part
				if (!isNaN(mslNum)) {
					existingMslNumbers.add(mslNum);
				}
			}
		}

		let nextMslNumber = 1;
		// Loop to find the smallest available MSL number
		while (existingMslNumbers.has(nextMslNumber)) {
			nextMslNumber++;
		}

		return `CR-${pad(nextMslNumber, 3)}`;
	}

	const agentDefaults = isAgentOrAdmin(user)
		? {
				contact_realtor: user.user_metadata?.full_name || '',
				contact_email: user.email || '',
				contact_phone: user.user_metadata?.phone || ''
			}
		: null;

	return {
		msl: await getMsl(),
		user, // Pass the user to the client for currentUserId in Uploader
		agentDefaults
	};
};

export const actions = {
	// ADD PROPERTY
	add: async (event) => {
		const { request, locals } = event; // Destructure locals to get supabaseClient
		const supabaseClient = locals.supabase;

		let user = null;
		let allow_private_access = true;
		if (typeof locals.getSession === 'function') {
			({ user, allow_private_access } = await locals.getSession());
		} else {
			const { data: { user: authUser }, error: authError } = await supabaseClient.auth.getUser();
			user = authError ? null : authUser;
			allow_private_access = await getAllowPrivateAccess(supabaseClient);
		}
		if (!user) {
			// The user is not signed in
			redirect(307, '/login?redirectTo=/properties/add'); // Redirect if not logged in
		}
		if (!canAccessPropertyManagement(user, allow_private_access)) {
			return fail(403, {
				error: 'Property posting is currently restricted to agency agents and administrators.'
			});
		}
		const userId = user.id; // Get the current user's ID

		const formData = await request.formData();

		// console.log("(app)/properties/add/+page.server.js formData is_active: ", formData.get('is_active'));

		// Extract property details
		const property = {
			user_id: userId, // Ensure user_id is from the authenticated session
			msl: formData.get('msl'),
			// is_active: formData.get('is_active') ?? true,
			// is_active: Boolean(formData.get('is_active')),
			// is_active: true,
			is_active: !['off', 'false'].includes((formData.get('is_active') || '').toLowerCase()),
			// is_active: ['on', 'true'].includes(formData.get('is_active')),
			// is_active: (formData.get('is_active') == 'on' ? true : false),
			// is_active: (formData.get('is_active') == 'Listed' ? true : false),
			description: formData.get('description'),
			address: formData.get('address'),
			location: JSON.parse(formData.get('location')),
			land_use: formData.get('land_use'),
			property_for: JSON.parse(formData.get('property_for')),
			lot_size: Number(formData.get('lot_size')),
			year_built: Number(formData.get('year_built')),
			building_size: Number(formData.get('building_size')),
			building_style: formData.get('building_style'),
			rooms: Number(formData.get('rooms')),
			beds: Number(formData.get('beds')),
			baths: Number(formData.get('baths')),
			half_baths: Number(formData.get('half_baths')),
			parking_spaces: Number(formData.get('parking_spaces')),
			features: JSON.parse(formData.get('features')),
			price: Number(formData.get('price')),
			rent: Number(formData.get('rent')),
			fees: Number(formData.get('fees')),
			taxes: Number(formData.get('taxes')),
			contact_email: formData.get('contact_email'),
			contact_phone: formData.get('contact_phone'),
			contact_realtor: formData.get('contact_realtor'),
		};
		const reservationToken = formData.get('msl_reservation_token');

		if (
			typeof property.msl !== 'string' ||
			!/^CR-\d{3,}$/.test(property.msl) ||
			typeof reservationToken !== 'string' ||
			!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
				reservationToken,
			)
		) {
			console.warn(`❌ Property add rejected: invalid MSL/reservation from user ${userId}`);
			return fail(400, {
				error: true,
				message: 'A valid MSL and reservation are required before adding a property.',
				property,
			});
		}

		// 1. Get the uploaded photo URLs/paths from the formData
		// This will be an array of strings (JSON stringified URLs/paths)
		const photoDataStrings = formData.getAll('photo_urls_and_paths');
		let uploadedPhotoDetails = [];
		if (photoDataStrings.length > 0) {
			uploadedPhotoDetails = photoDataStrings.map(str => JSON.parse(str));
		}

		let newPropertyId = null;

		try {
			const { data: reservationConfirmed, error: reservationError } =
				await supabaseClient.rpc('confirm_property_msl_reservation', {
					p_reservation_token: reservationToken,
					p_msl: property.msl,
				});

			if (reservationError) {
				console.error(`❌ Unable to confirm MSL ${property.msl} reservation for user ${userId}:`, reservationError.message);
				return fail(500, {
					error: true,
					message: `Unable to confirm the property MSL reservation: ${reservationError.message}`,
					property,
				});
			}

			if (!reservationConfirmed) {
				console.warn(`⏳ MSL ${property.msl} reservation expired for user ${userId}`);
				return fail(409, {
					error: true,
					message: 'The MSL reservation expired. Please submit the form again to reserve an available MSL.',
					property,
				});
			}

			// 1. Insert new property into 'properties' table
			// console.log('/properties/add/+page.server.js action -> add: ', property);
			const { data: resData, error: resErr } = await supabaseClient
				.from('properties')
				.insert(property)
				.select('id, msl') // Select the id and msl for later use
				.maybeSingle();

			if (resErr) {
				console.error(`❌ Failed to add property ${property.msl} for user ${userId}:`, resErr.message);
				if (resErr instanceof AuthApiError && resErr.status === 400) {
					return fail(400, {
						error: true,
						message: `Unable to add property, ${resErr.message}`,
						property,
					});
				}
				return fail(500, {
					error: true,
					message: `Unable to add property, ${resErr.message}`,
					property,
				});
			}

			newPropertyId = resData.id; // Get the ID of the newly created property
			const photoRecords = [];

			// 2. Prepare photo records using the already uploaded details from the client
			for (const photoDetail of uploadedPhotoDetails) {
				photoRecords.push({
					property_id: newPropertyId,
					msl: property.msl, // Using MSL from the newly created property
					file_url: photoDetail.publicUrl,
					file_path: photoDetail.filePath,
					name: photoDetail.originalName,
					user_id: userId,
				});
			}

			// 3. Insert photo records into 'photos' table
			if (photoRecords.length > 0) {
				const { error: photosInsertError } = await supabaseClient
					.from('photos')
					.insert(photoRecords);

				if (photosInsertError) {
					console.error(`❌ Property ${property.msl} was added for user ${userId}, but saving ${photoRecords.length} photo records failed:`, photosInsertError.message);
					// Consider cleanup here if property was created but photo records failed
					return fail(500, { message: 'Failed to save photo references in the database.' });
				}
			}

			console.log(`➕🏠 Property ${resData.msl} added by user ${userId} (${photoRecords.length} photos)`);
			return {
				success: true,
				property_id: resData.id,
				message: `Property ${resData.msl} added successfully!`
			};

		} catch (error) {
			console.error(`❌ Unexpected error adding property ${property.msl} for user ${userId}:`, error.message);
			// If a property was created but photo upload failed, you might want to clean up
			if (newPropertyId) {
				// Optionally delete the property if no photos were successfully linked
				// await supabaseClient.from('properties').delete().eq('id', newPropertyId);
			}
			return fail(500, { message: error.message || 'An unexpected error occurred during property creation.' });
		}
	},
};
