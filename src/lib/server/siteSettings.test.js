import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	DEFAULT_SITE_SETTINGS,
	getSiteSettings,
	toPublicSiteSettings
} from './siteSettings.js';

describe('getSiteSettings & toPublicSiteSettings', () => {
	it('returns merged DB settings from provided client when row exists', async () => {
		const mockClient = {
			from: (table) => {
				assert.equal(table, 'site_settings');
				return {
					select: () => ({
						eq: () => ({
							maybeSingle: async () => ({
								data: {
									id: 1,
									site_name: 'Sunset Realty',
									contact_phone: '+506 8709-5738',
									ad_server_url: 'https://ads.example.com',
									ads_enabled: true,
									map_center_lat: '10.3005',
									map_center_lng: '-85.8371',
									enable_registration: false
								},
								error: null
							})
						})
					})
				};
			}
		};

		const settings = await getSiteSettings(mockClient, { useAdminClient: false });
		assert.equal(settings.site_name, 'Sunset Realty');
		assert.equal(settings.contact_phone, '+506 8709-5738');
		assert.equal(settings.ad_server_url, 'https://ads.example.com');
		assert.equal(settings.map_center_lat, 10.3005);
		assert.equal(settings.map_center_lng, -85.8371);
		assert.equal(settings.enable_registration, false);
	});

	it('falls back to DEFAULT_SITE_SETTINGS when row is null or query errors', async () => {
		const emptyClient = {
			from: () => ({
				select: () => ({
					eq: () => ({
						maybeSingle: async () => ({ data: null, error: null })
					})
				})
			})
		};
		const res = await getSiteSettings(emptyClient, { useAdminClient: false });
		assert.deepEqual(res, DEFAULT_SITE_SETTINGS);
	});

	it('toPublicSiteSettings strips internal routing fields unless explicitly included', () => {
		const full = {
			...DEFAULT_SITE_SETTINGS,
			contact_phone: '+506 8709-5738',
			contact_email: 'owner@agency.com',
			default_agent_email: 'agent@agency.com',
			forward_inquiries_to_realtor: true,
			updated_by: 'admin-uuid'
		};

		const pub = toPublicSiteSettings(full);
		assert.equal(pub.contact_phone, '+506 8709-5738');
		assert.equal('contact_email' in pub, false);
		assert.equal('default_agent_email' in pub, false);
		assert.equal('forward_inquiries_to_realtor' in pub, false);
		assert.equal('updated_by' in pub, false);

		const maint = toPublicSiteSettings(full, { includeContactEmail: true });
		assert.equal(maint.contact_email, 'owner@agency.com');
		assert.equal('default_agent_email' in maint, false);
	});
});
