interface InjectedWebConfig {
  BRAND_NAME?: string;
  BRAND_COMPANY?: string;
  API_URL?: string;
  PUBLIC_APP_URL?: string;
  SERVER_URL?: string;
  BASE_URL?: string;
  FEATURE_DIGITAL_MENU?: string;
}

/** Written into the document by the `esenziat-web-config` plugin in vite.config.ts. */
type WebConfigHost = typeof globalThis & { __ESENZIAT_WEB_CONFIG__?: InjectedWebConfig };

export const webConfig = (() => {
  const injected = (globalThis as WebConfigHost).__ESENZIAT_WEB_CONFIG__ ?? {};

  return {
    brandName: typeof injected.BRAND_NAME === 'string' ? injected.BRAND_NAME : 'ESSENZIAT RESTAURANT OS',
    brandCompany: typeof injected.BRAND_COMPANY === 'string' ? injected.BRAND_COMPANY : 'ESSENZIAT DIGITAL',
    apiUrl: typeof injected.API_URL === 'string' ? injected.API_URL : '/api/v1',
    publicAppUrl: typeof injected.PUBLIC_APP_URL === 'string' ? injected.PUBLIC_APP_URL : window.location.origin,
    serverUrl: typeof injected.SERVER_URL === 'string' ? injected.SERVER_URL : window.location.origin,
    baseUrl: typeof injected.BASE_URL === 'string' ? injected.BASE_URL : '/',
    featureDigitalMenu: injected.FEATURE_DIGITAL_MENU !== '0',
  };
})();

export type WebConfig = typeof webConfig;
