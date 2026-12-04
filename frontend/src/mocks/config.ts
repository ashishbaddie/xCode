/**
 * TEMPORARY B1 switch.
 *
 * Development builds use isolated, contract-compatible fixtures until the A1
 * meeting endpoints are integrated. Production builds always exercise the real
 * REST API. Remove this module and the mock imports in B3.
 */
export const USE_MOCK_DATA = import.meta.env.DEV;
